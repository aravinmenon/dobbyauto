const express = require('express');
const { z } = require('zod');
const db = require('../config/db');
const redisSvc = require('../config/redis');
const { sendPushNotification } = require('../config/firebase');
const { requireAuth, requireRole } = require('../middleware/auth');
const fareService = require('../services/fareService');
const { getIO } = require('../services/socketService');
const { t } = require('../services/i18n');
const {
  notifyPhone,
  rideRequestText,
  rideBookedText,
  tripOtpText,
  publicNotifyResult,
} = require('../services/notifyService');
const { snapshotForTrip, stopDemoTracking } = require('../services/liveTracking');
const {
  sanitizeTrip,
  resendTripOtp,
  invalidateTripOtp,
} = require('../services/tripOtpService');

const router = express.Router();

const coordsSchema = z.object({
  pickupLat: z.number().min(-90).max(90),
  pickupLng: z.number().min(-180).max(180),
  dropLat: z.number().min(-90).max(90),
  dropLng: z.number().min(-180).max(180),
  vehicleType: z.enum(['auto', 'mini', 'sedan', 'suv']).default('auto'),
  tripType: z.enum(['local', 'outstation', 'airport', 'rental']).default('local'),
});

// Fare estimate
router.post('/estimate', requireAuth, async (req, res, next) => {
  try {
    const parsed = coordsSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid coordinates', details: parsed.error.flatten() });
    }

    const { pickupLat, pickupLng, dropLat, dropLng, vehicleType, tripType } = parsed.data;
    const config =
      (await fareService.getActiveFareConfig('Kaveripattinam', vehicleType, tripType)) ||
      (tripType !== 'local' ? await fareService.getActiveFareConfig('Kaveripattinam', vehicleType, 'local') : null);
    if (!config) {
      return res.status(404).json({ error: `Fare not configured for ${vehicleType} (${tripType})` });
    }

    const route = await fareService.getRouteDistanceKm(pickupLat, pickupLng, dropLat, dropLng);
    const fare = fareService.calculateFare(config, route.distanceKm);

    return res.json({
      vehicleType,
      tripType,
      distanceKm: route.distanceKm,
      durationMin: route.durationMin,
      estimatedFare: fare.estimatedFare,
      isNight: fare.isNight,
      baseFare: fare.baseFare,
      baseKm: fare.baseKm,
      extraKm: fare.extraKm,
      extraFare: fare.extraFare,
      perKmRate: fare.perKmRate,
      nightMultiplier: fare.nightMultiplier,
      currency: 'INR',
      routeSource: route.source,
    });
  } catch (err) {
    return next(err);
  }
});

// Create a booking
router.post('/', requireAuth, requireRole('customer'), async (req, res, next) => {
  try {
    const bookSchema = coordsSchema.extend({
      pickupAddress: z.string().min(2).max(250),
      dropAddress: z.string().min(2).max(250),
      paymentMethod: z.enum(['cash', 'upi']).default('cash'),
      pickupNote: z.string().max(200).optional().or(z.literal('')),
      riderName: z.string().max(100).optional().or(z.literal('')),
      riderPhone: z.string().max(15).optional().or(z.literal('')),
      passengerCount: z.number().int().min(1).max(6).optional(),
      goodsDetails: z.string().max(200).optional().or(z.literal('')),
      scheduledAt: z.string().max(40).optional().or(z.literal('')),
    });

    const parsed = bookSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid booking data', details: parsed.error.flatten() });
    }

    const d = parsed.data;
    const activeCheck = await db.query(
      `SELECT id FROM trips
       WHERE customer_id = $1 AND status IN ('requested', 'accepted', 'arrived', 'started')
       LIMIT 1`,
      [req.user.id]
    );
    if (activeCheck.rows[0]) {
      return res.status(409).json({ error: 'You already have an active trip', tripId: activeCheck.rows[0].id });
    }

    const config =
      (await fareService.getActiveFareConfig('Kaveripattinam', d.vehicleType, d.tripType)) ||
      (d.tripType !== 'local' ? await fareService.getActiveFareConfig('Kaveripattinam', d.vehicleType, 'local') : null);
    if (!config) {
      return res.status(404).json({ error: 'Service not available for selected vehicle/trip type' });
    }

    const route = await fareService.getRouteDistanceKm(d.pickupLat, d.pickupLng, d.dropLat, d.dropLng);
    const { estimatedFare } = fareService.calculateFare(config, route.distanceKm);

    const { rows } = await db.query(
      `INSERT INTO trips (
        customer_id, vehicle_type, trip_type,
        pickup_lat, pickup_lng, pickup_address,
        drop_lat, drop_lng, drop_address,
        estimated_km, estimated_fare, payment_method,
        pickup_note, rider_name, rider_phone, passenger_count, goods_details, scheduled_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
      RETURNING *`,
      [
        req.user.id,
        d.vehicleType,
        d.tripType,
        d.pickupLat,
        d.pickupLng,
        d.pickupAddress,
        d.dropLat,
        d.dropLng,
        d.dropAddress,
        route.distanceKm,
        estimatedFare,
        d.paymentMethod,
        d.pickupNote || null,
        d.riderName || null,
        d.riderPhone ? String(d.riderPhone).replace(/\D/g, '').slice(-10) : null,
        d.passengerCount || 1,
        d.goodsDetails || null,
        d.scheduledAt || null,
      ]
    );
    const trip = rows[0];

    // Find nearby drivers in Redis (within 5 km)
    const nearby = await redisSvc.findNearbyDrivers(d.pickupLat, d.pickupLng, 5, d.vehicleType, 10);
    const io = getIO();

    const driverAlertText = rideRequestText(trip);
    const driverNotifyResults = [];

    if (nearby.length > 0) {
      const driverIds = nearby.map((n) => n.driverId);
      const driversRes = await db.query(
        'SELECT id, phone, fcm_token FROM users WHERE id = ANY($1::uuid[])',
        [driverIds]
      );
      for (const drv of nearby) {
        const userRes = await db.query('SELECT * FROM users WHERE id = $1', [drv.driverId]);
        const profileRes = await db.query('SELECT * FROM drivers WHERE user_id = $1', [drv.driverId]);
        drv.name = userRes.rows[0]?.name || 'Driver';
        drv.phone = userRes.rows[0]?.phone || null;
        drv.vehicleNumber = profileRes.rows[0]?.vehicle_number || null;
      }

      for (const drv of nearby) {
        io?.to(`driver:${drv.driverId}`).emit('trip:new_request', {
          tripId: trip.id,
          pickupAddress: trip.pickup_address,
          dropAddress: trip.drop_address,
          pickupLat: trip.pickup_lat,
          pickupLng: trip.pickup_lng,
          estimatedKm: trip.estimated_km,
          estimatedFare: trip.estimated_fare,
          distanceToPickupKm: drv.distanceKm,
          paymentMethod: trip.payment_method,
          pickupNote: trip.pickup_note,
          riderName: trip.rider_name,
          riderPhone: trip.rider_phone,
          passengerCount: trip.passenger_count,
          goodsDetails: trip.goods_details,
          scheduledAt: trip.scheduled_at,
        });
      }

      for (const row of driversRes.rows) {
        if (row.fcm_token) {
          sendPushNotification(
            row.fcm_token,
            'New Auto Ride Request',
            `${trip.pickup_address} -> ${trip.drop_address} (Rs.${trip.estimated_fare})`,
            { tripId: trip.id }
          );
        }
        if (row.phone) {
          const sent = await notifyPhone(row.phone, driverAlertText);
          driverNotifyResults.push({
            driverId: row.id,
            ...publicNotifyResult(sent, { includeLinks: false }),
          });
        }
      }
    }

    const customerNotify = await notifyPhone(req.user.phone, rideBookedText(trip));

    return res.status(201).json({
      trip: sanitizeTrip(trip, { role: 'customer' }),
      nearbyDriversNotified: nearby.length,
      notifiedDrivers: nearby.map((drv) => ({
        driverId: drv.driverId,
        name: drv.name,
        vehicleNumber: drv.vehicleNumber,
        distanceKm: drv.distanceKm,
      })),
      driverAlerts: driverNotifyResults,
      customerAlert: publicNotifyResult(customerNotify),
      message: t(req.user.language, 'trip_requested'),
    });
  } catch (err) {
    return next(err);
  }
});

// Get active trip for current customer or driver
router.get('/active', requireAuth, async (req, res, next) => {
  try {
    const col = req.user.role === 'driver' ? 't.driver_id' : 't.customer_id';
    const { rows } = await db.query(
      `SELECT t.*,
              du.name AS driver_name, du.phone AS driver_phone,
              d.vehicle_number, d.upi_id AS driver_upi_id, d.rating_avg AS driver_rating,
              cu.name AS customer_name, cu.phone AS customer_phone
       FROM trips t
       LEFT JOIN users du ON du.id = t.driver_id
       LEFT JOIN drivers d ON d.user_id = t.driver_id
       LEFT JOIN users cu ON cu.id = t.customer_id
       WHERE ${col} = $1 AND t.status IN ('requested', 'accepted', 'arrived', 'started')
       ORDER BY t.created_at DESC
       LIMIT 1`,
      [req.user.id]
    );
    return res.json({ trip: sanitizeTrip(rows[0] || null, { role: req.user.role }) });
  } catch (err) {
    return next(err);
  }
});

// Live driver location + customer/driver distance for an active booking
router.get('/:id/track', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT * FROM trips WHERE id = $1', [req.params.id]);
    const trip = rows[0];
    if (!trip) return res.status(404).json({ error: 'Trip not found' });

    const allowed =
      req.user.role === 'admin' ||
      trip.customer_id === req.user.id ||
      trip.driver_id === req.user.id;
    if (!allowed) return res.status(403).json({ error: 'Not allowed' });

    return res.json(await snapshotForTrip(trip));
  } catch (err) {
    return next(err);
  }
});

// Trip history
router.get('/history', requireAuth, async (req, res, next) => {
  try {
    const col = req.user.role === 'driver' ? 't.driver_id' : 't.customer_id';
    const { rows } = await db.query(
      `SELECT t.*, du.name AS driver_name, d.vehicle_number
       FROM trips t
       LEFT JOIN users du ON du.id = t.driver_id
       LEFT JOIN drivers d ON d.user_id = t.driver_id
       WHERE ${col} = $1
       ORDER BY t.created_at DESC
       LIMIT 50`,
      [req.user.id]
    );
    return res.json({ trips: rows.map((trip) => sanitizeTrip(trip, { role: req.user.role })) });
  } catch (err) {
    return next(err);
  }
});

// Cancel trip
router.post('/:id/cancel', requireAuth, async (req, res, next) => {
  try {
    const reason = String(req.body?.reason || 'Cancelled by user').slice(0, 200);
    const { rows } = await db.query('SELECT * FROM trips WHERE id = $1', [req.params.id]);
    const trip = rows[0];
    if (!trip) return res.status(404).json({ error: 'Trip not found' });

    const isOwner = trip.customer_id === req.user.id || trip.driver_id === req.user.id;
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not allowed' });
    }
    if (!['requested', 'accepted', 'arrived'].includes(trip.status)) {
      return res.status(400).json({ error: 'Cannot cancel a trip already in progress or completed' });
    }

    const updated = await db.query(
      `UPDATE trips SET status = 'cancelled', cancelled_by = $1, cancel_reason = $2
       WHERE id = $3 RETURNING *`,
      [req.user.role, reason, trip.id]
    );

    if (trip.driver_id) {
      await redisSvc.setDriverActiveTrip(trip.driver_id, null);
    }
    await invalidateTripOtp(trip.id);
    stopDemoTracking(trip.id);
    getIO()?.to(`trip:${trip.id}`).emit('trip:status_changed', {
      tripId: trip.id,
      status: 'cancelled',
      cancelledBy: req.user.role,
    });

    return res.json({
      trip: sanitizeTrip(updated.rows[0], { role: req.user.role }),
      message: t(req.user.language, 'trip_cancelled'),
    });
  } catch (err) {
    return next(err);
  }
});

// Resend a new 6-digit trip OTP to the customer
router.post('/:id/resend-otp', requireAuth, requireRole('customer'), async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT * FROM trips WHERE id = $1 AND customer_id = $2', [
      req.params.id,
      req.user.id,
    ]);
    const trip = rows[0];
    const resent = await resendTripOtp(trip);
    if (!resent.ok) {
      return res.status(resent.status).json({
        error: resent.error,
        retryAfterSec: resent.retryAfterSec,
      });
    }

    const customerAlert = publicNotifyResult(
      await notifyPhone(req.user.phone, tripOtpText(resent.otp), {
        otp: resent.otp,
        otpExpiryMinutes: 1440,
      })
    );

    return res.json({
      ok: true,
      trip: sanitizeTrip(resent.trip, { role: 'customer' }),
      customerAlert,
      message: 'New trip OTP sent by SMS and WhatsApp',
    });
  } catch (err) {
    return next(err);
  }
});

// Rate completed trip
router.post('/:id/rate', requireAuth, requireRole('customer'), async (req, res, next) => {
  try {
    const parsed = z
      .object({
        stars: z.number().int().min(1).max(5),
        comment: z.string().max(300).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid rating' });

    const { rows } = await db.query('SELECT * FROM trips WHERE id = $1 AND customer_id = $2', [
      req.params.id,
      req.user.id,
    ]);
    const trip = rows[0];
    if (!trip || trip.status !== 'completed' || !trip.driver_id) {
      return res.status(400).json({ error: 'Only completed trips can be rated' });
    }

    await db.withTransaction(async (client) => {
      await client.query(
        `INSERT INTO ratings (trip_id, from_user_id, to_user_id, stars, comment)
         VALUES ($1, $2, $3, $4, $5)`,
        [trip.id, req.user.id, trip.driver_id, parsed.data.stars, parsed.data.comment || null]
      );
      await client.query(
        `UPDATE drivers
         SET rating_avg = (
           SELECT ROUND(AVG(stars)::numeric, 2) FROM ratings WHERE to_user_id = $1
         )
         WHERE user_id = $1`,
        [trip.driver_id]
      );
    });

    return res.status(201).json({ ok: true });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Trip already rated' });
    return next(err);
  }
});

// Trigger SOS
router.post('/:id/sos', requireAuth, async (req, res, next) => {
  try {
    const parsed = z
      .object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Valid GPS coordinates required' });

    const { rows } = await db.query(
      `INSERT INTO sos_alerts (trip_id, user_id, lat, lng)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [req.params.id === 'none' ? null : req.params.id, req.user.id, parsed.data.lat, parsed.data.lng]
    );

    getIO()?.to('admin').emit('admin:sos_alert', {
      alert: rows[0],
      userId: req.user.id,
      phone: req.user.phone,
    });

    return res.status(201).json({
      alert: rows[0],
      emergencyDial: '112',
      message: t(req.user.language, 'sos_received'),
    });
  } catch (err) {
    return next(err);
  }
});

// Submit complaint
router.post('/complaints', requireAuth, async (req, res, next) => {
  try {
    const parsed = z
      .object({
        tripId: z.string().uuid().optional(),
        category: z.string().min(2).max(50),
        description: z.string().min(5).max(500),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid complaint details' });

    const { rows } = await db.query(
      `INSERT INTO complaints (trip_id, raised_by_user_id, category, description)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [parsed.data.tripId || null, req.user.id, parsed.data.category, parsed.data.description]
    );

    return res.status(201).json({ complaint: rows[0] });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
