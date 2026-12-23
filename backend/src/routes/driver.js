const express = require('express');
const { z } = require('zod');
const db = require('../config/db');
const redisSvc = require('../config/redis');
const { sendPushNotification } = require('../config/firebase');
const { requireAuth, requireRole } = require('../middleware/auth');
const { uploadDriverDoc } = require('../middleware/upload');
const fareService = require('../services/fareService');
const { getIO } = require('../services/socketService');
const { t } = require('../services/i18n');
const {
  notifyPhone,
  rideAcceptedCustomerDetailsText,
  tripOtpText,
  rideAcceptedDriverText,
  rideArrivedCustomerText,
  rideStartedText,
  rideCompletedText,
  publicNotifyResult,
} = require('../services/notifyService');
const { startDemoTracking, stopDemoTracking, updateDriverLiveLocation, snapshotForTrip } = require('../services/liveTracking');
const { sanitizeTrip, issueTripOtp, verifyTripOtp } = require('../services/tripOtpService');

const router = express.Router();
router.use(requireAuth, requireRole('driver'));

// Create or update driver profile
router.post('/profile', async (req, res, next) => {
  try {
    const parsed = z
      .object({
        vehicleType: z.enum(['auto', 'mini', 'sedan', 'suv']).default('auto'),
        vehicleNumber: z.string().min(5).max(30),
        licenseNumber: z.string().min(5).max(40),
        upiId: z.string().max(100).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid driver details', details: parsed.error.flatten() });
    }

    const d = parsed.data;
    const { rows } = await db.query(
      `INSERT INTO drivers (user_id, vehicle_type, vehicle_number, license_number, upi_id)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id) DO UPDATE SET
         vehicle_type = EXCLUDED.vehicle_type,
         vehicle_number = EXCLUDED.vehicle_number,
         license_number = EXCLUDED.license_number,
         upi_id = EXCLUDED.upi_id
       RETURNING *`,
      [req.user.id, d.vehicleType, d.vehicleNumber.toUpperCase(), d.licenseNumber.toUpperCase(), d.upiId || null]
    );

    return res.json({ driver: rows[0] });
  } catch (err) {
    return next(err);
  }
});

// Get driver profile & documents
router.get('/profile', async (req, res, next) => {
  try {
    const driverRes = await db.query('SELECT * FROM drivers WHERE user_id = $1', [req.user.id]);
    const docsRes = await db.query(
      'SELECT id, doc_type, status, rejection_reason, uploaded_at FROM driver_documents WHERE driver_id = $1 ORDER BY uploaded_at DESC',
      [req.user.id]
    );
    return res.json({
      driver: driverRes.rows[0] || null,
      documents: docsRes.rows,
    });
  } catch (err) {
    return next(err);
  }
});

// Upload driver KYC document (stored privately outside web root)
router.post('/documents', uploadDriverDoc.single('file'), async (req, res, next) => {
  try {
    const docType = req.body?.docType;
    if (!['dl', 'rc', 'insurance', 'permit', 'photo'].includes(docType)) {
      return res.status(400).json({ error: 'Invalid docType (dl, rc, insurance, permit, photo)' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Document file is required' });
    }

    const { rows } = await db.query(
      `INSERT INTO driver_documents (driver_id, doc_type, file_path)
       VALUES ($1, $2, $3)
       RETURNING id, doc_type, status, uploaded_at`,
      [req.user.id, docType, req.file.filename]
    );

    return res.status(201).json({ document: rows[0] });
  } catch (err) {
    return next(err);
  }
});

// Toggle online/offline
router.patch('/status', async (req, res, next) => {
  try {
    const parsed = z
      .object({
        isOnline: z.boolean(),
        lat: z.number().min(-90).max(90).optional(),
        lng: z.number().min(-180).max(180).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid status payload' });

    const drvRes = await db.query('SELECT * FROM drivers WHERE user_id = $1', [req.user.id]);
    const drv = drvRes.rows[0];
    if (!drv) return res.status(404).json({ error: 'Complete driver profile first' });
    if (parsed.data.isOnline && drv.approval_status !== 'approved') {
      return res.status(403).json({ error: `Driver account is ${drv.approval_status}. Wait for admin approval.` });
    }

    await db.query('UPDATE drivers SET is_online = $1 WHERE user_id = $2', [parsed.data.isOnline, req.user.id]);

    if (parsed.data.isOnline && parsed.data.lat != null && parsed.data.lng != null) {
      await redisSvc.setDriverLocation(req.user.id, parsed.data.lat, parsed.data.lng, drv.vehicle_type);
    } else if (!parsed.data.isOnline) {
      await redisSvc.removeDriverLocation(req.user.id, drv.vehicle_type);
    }

    return res.json({ isOnline: parsed.data.isOnline });
  } catch (err) {
    return next(err);
  }
});

// Open ride requests waiting for a driver
router.get('/trips/open', async (req, res, next) => {
  try {
    const drvRes = await db.query('SELECT * FROM drivers WHERE user_id = $1', [req.user.id]);
    const drv = drvRes.rows[0];
    if (!drv) return res.status(404).json({ error: 'Complete driver profile first' });

    const { rows } = await db.query(
      `SELECT t.*, cu.name AS customer_name, cu.phone AS customer_phone
       FROM trips t
       LEFT JOIN users cu ON cu.id = t.customer_id
       WHERE t.status = 'requested' AND t.driver_id IS NULL
       ORDER BY t.created_at DESC
       LIMIT 20`
    );
    const trips = rows
      .filter((trip) => trip.vehicle_type === drv.vehicle_type)
      .map((trip) => sanitizeTrip(trip, { role: 'driver' }));
    return res.json({ trips });
  } catch (err) {
    return next(err);
  }
});

// Push live GPS so the customer can see driver location and distance
router.post('/location', async (req, res, next) => {
  try {
    const parsed = z
      .object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
        heading: z.number().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Valid GPS coordinates required' });

    const drvRes = await db.query('SELECT * FROM drivers WHERE user_id = $1', [req.user.id]);
    const drv = drvRes.rows[0];
    if (!drv) return res.status(404).json({ error: 'Complete driver profile first' });

    const live = await updateDriverLiveLocation({
      driverId: req.user.id,
      lat: parsed.data.lat,
      lng: parsed.data.lng,
      vehicleType: drv.vehicle_type,
      heading: parsed.data.heading || 0,
      manual: true,
    });
    return res.json({ ok: true, ...live });
  } catch (err) {
    return next(err);
  }
});

// Accept ride request (atomic with Redis lock + DB check)
router.post('/trips/:id/accept', async (req, res, next) => {
  try {
    const tripId = req.params.id;
    const locked = await redisSvc.acquireTripLock(tripId, req.user.id, 15);
    if (!locked) {
      return res.status(409).json({ error: 'Another driver is already accepting this ride' });
    }

    const updated = await db.query(
      `UPDATE trips
       SET driver_id = $1, status = 'accepted'
       WHERE id = $2 AND status = 'requested' AND driver_id IS NULL
       RETURNING *`,
      [req.user.id, tripId]
    );

    const accepted = updated.rows[0];
    if (!accepted) {
      return res.status(409).json({ error: 'Ride is no longer available' });
    }

    const issued = await issueTripOtp(accepted.id);
    const trip = issued.trip || accepted;

    await redisSvc.setDriverActiveTrip(req.user.id, trip.id);

    const drvInfo = await db.query(
      `SELECT u.name, u.phone, d.vehicle_number, d.upi_id, d.rating_avg
       FROM users u JOIN drivers d ON d.user_id = u.id WHERE u.id = $1`,
      [req.user.id]
    );
    const custInfo = await db.query('SELECT fcm_token, language, phone, name FROM users WHERE id = $1', [
      trip.customer_id,
    ]);
    const customer = custInfo.rows[0] || {};
    const driver = drvInfo.rows[0] || {};

    getIO()?.to(`user:${trip.customer_id}`).emit('trip:status_changed', {
      tripId: trip.id,
      status: 'accepted',
      driver,
    });

    if (customer.fcm_token) {
      sendPushNotification(
        customer.fcm_token,
        'dobbyauto',
        t(customer.language, 'trip_accepted'),
        { tripId: trip.id }
      );
    }

    let customerAlert = null;
    if (customer.phone) {
      const detailsAlert = publicNotifyResult(
        await notifyPhone(customer.phone, rideAcceptedCustomerDetailsText(trip, driver))
      );
      const otpAlert = publicNotifyResult(
        await notifyPhone(customer.phone, tripOtpText(issued.otp), {
          otp: issued.otp,
          otpExpiryMinutes: 1440,
        })
      );
      customerAlert = { details: detailsAlert, otp: otpAlert };
    }
    const driverAlert = req.user.phone
      ? publicNotifyResult(await notifyPhone(req.user.phone, rideAcceptedDriverText(trip, customer)))
      : null;

    await startDemoTracking(trip, req.user.id);
    const tracking = await snapshotForTrip({ ...trip, driver_id: req.user.id });
    if (tracking.driverLocation) {
      getIO()?.to(`user:${trip.customer_id}`).emit('trip:driver_location', {
        tripId: trip.id,
        driverId: req.user.id,
        ...tracking.driverLocation,
      });
    }

    return res.json({
      trip: sanitizeTrip(
        { ...trip, driver_name: driver.name, driver_phone: driver.phone, vehicle_number: driver.vehicle_number },
        { role: 'driver' }
      ),
      customerAlert,
      driverAlert,
      tracking,
    });
  } catch (err) {
    return next(err);
  }
});

// Reject ride request
router.post('/trips/:id/reject', async (_req, res) => {
  return res.json({ ok: true });
});

// Mark arrived at pickup
router.post('/trips/:id/arrived', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `UPDATE trips SET status = 'arrived'
       WHERE id = $1 AND driver_id = $2 AND status = 'accepted'
       RETURNING *`,
      [req.params.id, req.user.id]
    );
    const trip = rows[0];
    if (!trip) return res.status(400).json({ error: 'Cannot mark arrived for this trip' });

    getIO()?.to(`trip:${trip.id}`).to(`user:${trip.customer_id}`).emit('trip:status_changed', {
      tripId: trip.id,
      status: 'arrived',
    });

    const custInfo = await db.query('SELECT phone FROM users WHERE id = $1', [trip.customer_id]);
    const customerAlert = custInfo.rows[0]?.phone
      ? publicNotifyResult(await notifyPhone(custInfo.rows[0].phone, rideArrivedCustomerText(trip)))
      : null;

    return res.json({ trip: sanitizeTrip(trip, { role: 'driver' }), customerAlert });
  } catch (err) {
    return next(err);
  }
});

async function startTripWithOtp(req, res, next) {
  try {
    const otp = String(req.body?.otp || '').trim();
    const existing = await db.query(
      'SELECT * FROM trips WHERE id = $1 AND driver_id = $2',
      [req.params.id, req.user.id]
    );
    const trip = existing.rows[0];
    if (!trip) {
      return res.status(403).json({ error: 'Only the assigned driver can verify this OTP' });
    }

    const verified = await verifyTripOtp(trip, otp);
    if (!verified.ok) {
      return res.status(verified.status).json({
        error: verified.error,
        attemptsRemaining: verified.attemptsRemaining,
      });
    }

    const { rows } = await db.query(
      `UPDATE trips SET status = 'started', started_at = NOW()
       WHERE id = $1 RETURNING *`,
      [trip.id]
    );

    getIO()?.to(`trip:${trip.id}`).to(`user:${trip.customer_id}`).emit('trip:status_changed', {
      tripId: trip.id,
      status: 'started',
    });

    const custInfo = await db.query('SELECT phone FROM users WHERE id = $1', [trip.customer_id]);
    if (custInfo.rows[0]?.phone) await notifyPhone(custInfo.rows[0].phone, rideStartedText(rows[0]));
    if (req.user.phone) await notifyPhone(req.user.phone, rideStartedText(rows[0]));

    return res.json({ trip: sanitizeTrip(rows[0], { role: 'driver' }) });
  } catch (err) {
    return next(err);
  }
}

// Verify 6-digit customer OTP and start the ride
router.post('/trips/:id/verify-otp', startTripWithOtp);
router.post('/trips/:id/start', startTripWithOtp);

// Complete ride & record cash/UPI payment + commission
router.post('/trips/:id/complete', async (req, res, next) => {
  try {
    const parsed = z
      .object({
        paymentMethod: z.enum(['cash', 'upi']).default('cash'),
        finalFare: z.number().positive().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid completion data' });

    const result = await db.withTransaction(async (client) => {
      const tripRes = await client.query(
        `SELECT * FROM trips WHERE id = $1 AND driver_id = $2 AND status = 'started' FOR UPDATE`,
        [req.params.id, req.user.id]
      );
      const trip = tripRes.rows[0];
      if (!trip) return null;

      const fareConfig = await fareService.getActiveFareConfig('Kaveripattinam', trip.vehicle_type, trip.trip_type);
      const commissionPercent = Number(fareConfig?.commission_percent ?? 10);
      const finalFare = Number(parsed.data.finalFare ?? trip.estimated_fare);
      const commissionAmount = Number(((finalFare * commissionPercent) / 100).toFixed(2));

      const updatedTrip = await client.query(
        `UPDATE trips
         SET status = 'completed',
             final_fare = $1,
             commission_amount = $2,
             payment_method = $3,
             payment_status = 'paid',
             completed_at = NOW()
         WHERE id = $4
         RETURNING *`,
        [finalFare, commissionAmount, parsed.data.paymentMethod, trip.id]
      );

      await client.query(
        `UPDATE drivers
         SET total_trips = total_trips + 1,
             commission_balance = commission_balance + $1
         WHERE user_id = $2`,
        [commissionAmount, req.user.id]
      );

      await client.query(
        `INSERT INTO commission_ledger (driver_id, trip_id, amount, type, note)
         VALUES ($1, $2, $3, 'trip_fee', $4)`,
        [req.user.id, trip.id, commissionAmount, `Trip ${trip.id} (${parsed.data.paymentMethod})`]
      );

      return updatedTrip.rows[0];
    });

    if (!result) return res.status(400).json({ error: 'Active started trip not found' });

    await redisSvc.setDriverActiveTrip(req.user.id, null);
    stopDemoTracking(result.id);
    getIO()?.to(`trip:${result.id}`).to(`user:${result.customer_id}`).emit('trip:status_changed', {
      tripId: result.id,
      status: 'completed',
      finalFare: result.final_fare,
      paymentMethod: result.payment_method,
      pickupAddress: result.pickup_address,
      dropAddress: result.drop_address,
    });

    const custInfo = await db.query('SELECT phone FROM users WHERE id = $1', [result.customer_id]);
    if (custInfo.rows[0]?.phone) await notifyPhone(custInfo.rows[0].phone, rideCompletedText(result));
    if (req.user.phone) await notifyPhone(req.user.phone, rideCompletedText(result));

    return res.json({ trip: sanitizeTrip(result, { role: 'driver' }) });
  } catch (err) {
    return next(err);
  }
});

// Driver earnings & commission balance
router.get('/earnings', async (req, res, next) => {
  try {
    const summary = await db.query(
      `SELECT
         COUNT(*)::int AS completed_trips,
         COALESCE(SUM(final_fare), 0)::numeric(10,2) AS total_fare_collected,
         COALESCE(SUM(commission_amount), 0)::numeric(10,2) AS total_commission
       FROM trips
       WHERE driver_id = $1 AND status = 'completed'`,
      [req.user.id]
    );
    const drv = await db.query('SELECT commission_balance FROM drivers WHERE user_id = $1', [req.user.id]);
    const ledger = await db.query(
      'SELECT * FROM commission_ledger WHERE driver_id = $1 ORDER BY created_at DESC LIMIT 20',
      [req.user.id]
    );

    return res.json({
      summary: summary.rows[0],
      commissionBalanceDue: drv.rows[0]?.commission_balance || '0.00',
      ledger: ledger.rows,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
