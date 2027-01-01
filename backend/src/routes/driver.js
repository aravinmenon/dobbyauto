const express = require('express');
const { z } = require('zod');
const db = require('../config/db');
const { getDemoState } = require('../config/demoStore');
const catalogService = require('../services/catalogService');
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
const { sendTripInvoice } = require('../services/invoiceService');
const { startDemoTracking, stopDemoTracking, updateDriverLiveLocation, snapshotForTrip } = require('../services/liveTracking');
const { closeDispatch } = require('../services/dispatchService');
const { sanitizeTrip, issueTripOtp, verifyTripOtp } = require('../services/tripOtpService');

const router = express.Router();
router.use(requireAuth, requireRole('driver'));

// Create or update driver profile
router.post('/profile', async (req, res, next) => {
  try {
    const parsed = z
      .object({
        vehicleType: z.enum(['auto', 'mini', 'sedan', 'suv', 'tempo', 'van']).default('auto'),
        vehicleNumber: z.string().min(5).max(30),
        licenseNumber: z.string().min(5).max(40),
        upiId: z.string().max(100).optional(),
        vehicleModel: z.string().max(80).optional(),
        seatingCapacity: z.number().int().min(1).max(20).optional(),
        bankAccount: z.string().max(30).optional(),
        ifscCode: z.string().max(20).optional(),
        govIdNumber: z.string().max(40).optional(),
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

    const drv = rows[0];
    if (drv) {
      if (d.vehicleModel !== undefined) drv.vehicle_model = d.vehicleModel;
      if (d.seatingCapacity !== undefined) drv.seating_capacity = d.seatingCapacity;
      if (d.bankAccount !== undefined) drv.bank_account = d.bankAccount;
      if (d.ifscCode !== undefined) drv.ifsc_code = d.ifscCode;
      if (d.govIdNumber !== undefined) drv.gov_id_number = d.govIdNumber;
    }

    return res.json({ driver: drv });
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
    if (!['dl', 'rc', 'insurance', 'permit', 'photo', 'gov_id', 'fitness'].includes(docType)) {
      return res.status(400).json({ error: 'Invalid docType (dl, rc, insurance, permit, photo, gov_id, fitness)' });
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

    const updated = await db.query(
      'UPDATE drivers SET is_online = $1 WHERE user_id = $2 RETURNING *',
      [parsed.data.isOnline, req.user.id]
    );

    if (parsed.data.isOnline && parsed.data.lat != null && parsed.data.lng != null) {
      await redisSvc.setDriverLocation(req.user.id, parsed.data.lat, parsed.data.lng, drv.vehicle_type);
    } else if (!parsed.data.isOnline) {
      await redisSvc.removeDriverLocation(req.user.id, drv.vehicle_type);
    }

    return res.json({ isOnline: parsed.data.isOnline, driver: updated.rows[0] || { ...drv, is_online: parsed.data.isOnline } });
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
    if (drv.approval_status !== 'approved' || !drv.is_online) {
      return res.json({ trips: [] });
    }

    const activeRes = await db.query(
      "SELECT id FROM trips WHERE driver_id = $1 AND status IN ('accepted', 'arrived', 'started') LIMIT 1",
      [req.user.id]
    );
    if (activeRes.rows[0]) {
      return res.json({ trips: [] });
    }

    const { rows } = await db.query(
      `SELECT t.*, cu.name AS customer_name, cu.phone AS customer_phone
       FROM trips t
       LEFT JOIN users cu ON cu.id = t.customer_id
       WHERE t.status = 'requested' AND t.driver_id IS NULL
       ORDER BY t.created_at DESC
       LIMIT 20`
    );
    const rejected = new Set(
      (getDemoState().rejected_trips || [])
        .filter((r) => r.driverId === req.user.id)
        .map((r) => r.tripId)
    );
    const trips = rows
      .filter((trip) => trip.vehicle_type === drv.vehicle_type && !rejected.has(trip.id))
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
    const drvRes = await db.query('SELECT * FROM drivers WHERE user_id = $1', [req.user.id]);
    const drv = drvRes.rows[0];
    if (!drv || drv.approval_status !== 'approved') {
      return res.status(403).json({ error: 'Only admin-approved drivers can accept rides' });
    }

    const activeRes = await db.query(
      "SELECT id FROM trips WHERE driver_id = $1 AND status IN ('accepted', 'arrived', 'started') LIMIT 1",
      [req.user.id]
    );
    if (activeRes.rows[0]) {
      return res.status(409).json({ error: 'Finish your active trip before accepting another booking' });
    }

    const tripCheck = await db.query('SELECT * FROM trips WHERE id = $1', [tripId]);
    const targetTrip = tripCheck.rows[0];
    if (!targetTrip) return res.status(404).json({ error: 'Trip not found' });
    if (targetTrip.vehicle_type !== drv.vehicle_type) {
      return res.status(403).json({
        error: `This booking is for ${targetTrip.vehicle_type.toUpperCase()}, not your ${drv.vehicle_type.toUpperCase()}`,
      });
    }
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

    await closeDispatch(trip.id, 'accepted', accepted.dispatch_notified);
    await redisSvc.setDriverActiveTrip(req.user.id, trip.id);

    const drvInfo = await db.query(
      `SELECT u.name, u.phone, d.vehicle_number, d.upi_id, d.rating_avg
       FROM users u JOIN drivers d ON d.user_id = u.id WHERE u.id = $1`,
      [req.user.id]
    );
    const custInfo = await db.query('SELECT fcm_token, language, phone, email, name FROM users WHERE id = $1', [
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
          email: customer.email,
          emailSubject: 'TN Ride trip OTP',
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
             payment_status = CASE WHEN $3 = 'cash' OR payment_status = 'paid' THEN 'paid' ELSE 'pending' END,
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

      await catalogService.recordPayment({
        tripId: trip.id,
        customerId: trip.customer_id,
        amount: finalFare,
        method: parsed.data.paymentMethod,
        status: parsed.data.paymentMethod === 'cash' || updatedTrip.rows[0]?.payment_status === 'paid' ? 'paid' : 'pending',
      });
      await catalogService.recordStatus({
        tripId: trip.id,
        status: 'completed',
        actorRole: 'driver',
        actorId: req.user.id,
        note: 'Payment completed',
      });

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

    const custInfo = await db.query('SELECT phone, email FROM users WHERE id = $1', [result.customer_id]);
    if (custInfo.rows[0]?.phone) {
      await notifyPhone(custInfo.rows[0].phone, rideCompletedText(result), {
        email: custInfo.rows[0].email,
        emailSubject: 'TN Ride trip completed',
      });
    }
    if (req.user.phone) await notifyPhone(req.user.phone, rideCompletedText(result));
    const invoiceSend = await sendTripInvoice(result.id).catch((err) => ({
      delivered: false,
      error: err.message,
    }));

    return res.json({
      trip: sanitizeTrip(result, { role: 'driver' }),
      invoiceSend: invoiceSend.send || invoiceSend,
    });
  } catch (err) {
    return next(err);
  }
});

// Reject an incoming ride request
router.post('/trips/:id/reject', async (req, res) => {
  const state = getDemoState();
  state.rejected_trips = state.rejected_trips || [];
  state.rejected_trips.push({
    tripId: req.params.id,
    driverId: req.user.id,
    rejectedAt: new Date().toISOString(),
  });
  return res.json({ ok: true, tripId: req.params.id });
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
    const drv = await db.query('SELECT * FROM drivers WHERE user_id = $1', [req.user.id]);
    const ledger = await db.query(
      'SELECT * FROM commission_ledger WHERE driver_id = $1 ORDER BY created_at DESC LIMIT 20',
      [req.user.id]
    );

    const state = getDemoState();
    const myTrips = (state.trips || []).filter((t) => t.driver_id === req.user.id && t.status === 'completed');
    const now = Date.now();
    const dayMs = 86400000;
    const sumSince = (ms) =>
      myTrips
        .filter((t) => now - new Date(t.completed_at || t.created_at).getTime() <= ms)
        .reduce((acc, t) => acc + Number(t.final_fare || 0) - Number(t.commission_amount || 0), 0);

    const dailyNet = sumSince(dayMs);
    const weeklyNet = sumSince(7 * dayMs);
    const monthlyNet = sumSince(30 * dayMs);
    const withdrawals = (state.withdrawal_requests || []).filter((w) => w.driver_id === req.user.id);
    const walletBalance = Number(drv.rows[0]?.wallet_balance || 0) + monthlyNet;

    return res.json({
      summary: summary.rows[0],
      commissionBalanceDue: drv.rows[0]?.commission_balance || '0.00',
      walletBalance: walletBalance.toFixed(2),
      breakdown: {
        daily: Number(dailyNet.toFixed(2)),
        weekly: Number(weeklyNet.toFixed(2)),
        monthly: Number(monthlyNet.toFixed(2)),
        incentives: myTrips.length >= 5 ? 350 : 0,
      },
      tripWise: myTrips.slice(-15).reverse().map((t) => ({
        id: t.id,
        pickupAddress: t.pickup_address,
        dropAddress: t.drop_address,
        fare: Number(t.final_fare || 0),
        commission: Number(t.commission_amount || 0),
        net: Number((Number(t.final_fare || 0) - Number(t.commission_amount || 0)).toFixed(2)),
        paymentMethod: t.payment_method,
        completedAt: t.completed_at || t.created_at,
      })),
      withdrawals,
      ledger: ledger.rows,
    });
  } catch (err) {
    return next(err);
  }
});

// Driver withdrawal request
router.post('/withdraw', async (req, res) => {
  const parsed = z
    .object({
      amount: z.number().positive().max(100000),
      upiId: z.string().min(3).max(100).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Valid positive amount is required' });

  const profile = await db.query('SELECT * FROM drivers WHERE user_id = $1', [req.user.id]);
  const reqItem = await catalogService.createWithdrawal({
    driverId: req.user.id,
    amount: Number(parsed.data.amount),
    upiId: parsed.data.upiId || profile.rows[0]?.upi_id || '',
  });
  return res.status(201).json({ withdrawal: reqItem });
});

// Driver demand hotspots & daily bonus target
router.get('/demand', async (req, res, next) => {
  try {
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const { rows } = await db.query(
      `SELECT id, status, final_fare, completed_at, created_at FROM trips WHERE driver_id = $1 AND status = 'completed' ORDER BY created_at DESC LIMIT 50`,
      [req.user.id]
    );
    const completedToday = rows.filter((t) => String(t.completed_at || t.created_at || '').startsWith(todayPrefix)).length;
    const targetTrips = 5;
    const bonusAmount = 150;
    return res.json({
      hotspots: [
        { id: 'hs_bus_stand', name: 'Kaveripattinam Bus Stand', level: 'HIGH', bonus: '+₹20 peak' },
        { id: 'hs_market', name: 'Kaveripattinam Daily Market', level: 'HIGH', bonus: '+₹15 peak' },
        { id: 'hs_krishnagiri', name: 'Krishnagiri New Bus Stand', level: 'HIGH', bonus: '+₹25 peak' },
        { id: 'hs_junction', name: 'Krishnagiri Road Junction', level: 'MEDIUM', bonus: 'Steady' },
      ],
      dailyTarget: {
        completedToday,
        targetTrips,
        bonusAmount,
        unlocked: completedToday >= targetTrips,
      },
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
