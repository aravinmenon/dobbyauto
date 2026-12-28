const express = require('express');
const { z } = require('zod');
const db = require('../config/db');
const catalogService = require('../services/catalogService');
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
const { assertLocalAreaTrip } = require('../services/placesService');
const { loadTripInvoice, sendTripInvoice } = require('../services/invoiceService');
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
  stops: z
    .array(
      z.object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
        address: z.string().max(255).optional(),
      })
    )
    .max(2)
    .optional(),
  vehicleType: z.enum(['auto', 'mini', 'sedan', 'suv', 'tempo', 'van']).default('auto'),
  tripType: z.enum(['local', 'outstation', 'oneway', 'roundtrip', 'rental', 'airport', 'scheduled']).default('local'),
});

async function evaluateCoupon(code, fareAmount) {
  if (!code) return { valid: false, discountAmount: 0, coupon: null };
  const coupon = await catalogService.findCoupon(code);
  if (!coupon) return { valid: false, discountAmount: 0, coupon: null, error: 'Invalid or expired coupon code' };
  if (fareAmount < Number(coupon.minFare || 0)) {
    return { valid: false, discountAmount: 0, coupon, error: `Minimum fare ₹${coupon.minFare} required for ${coupon.code}` };
  }
  let discount = 0;
  if (coupon.discountType === 'percent') {
    discount = Math.round((fareAmount * Number(coupon.discountValue)) / 100);
    if (coupon.maxDiscount) discount = Math.min(discount, Number(coupon.maxDiscount));
  } else {
    discount = Number(coupon.discountValue);
  }
  discount = Math.min(discount, Math.max(0, fareAmount - 20));
  return { valid: true, discountAmount: discount, coupon };
}

// Validate coupon
router.post('/validate-coupon', requireAuth, async (req, res, next) => {
  try {
  const { code, fare } = req.body || {};
  const fareAmount = Number(fare || 0);
  const result = await evaluateCoupon(code, fareAmount);
  if (!result.valid) {
    return res.status(400).json({ valid: false, error: result.error || 'Invalid coupon' });
  }
  return res.json({
    valid: true,
    code: result.coupon.code,
    title: result.coupon.title,
    discountAmount: result.discountAmount,
    finalFare: Math.max(20, fareAmount - result.discountAmount),
  });
  } catch (err) {
    return next(err);
  }
});

// Fare estimate
router.post('/estimate', requireAuth, async (req, res, next) => {
  try {
    const parsed = coordsSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid coordinates', details: parsed.error.flatten() });
    }

    const { pickupLat, pickupLng, dropLat, dropLng, stops, vehicleType, tripType } = parsed.data;
    const config =
      (await fareService.getActiveFareConfig('Kaveripattinam', vehicleType, tripType)) ||
      (tripType !== 'local' ? await fareService.getActiveFareConfig('Kaveripattinam', vehicleType, 'local') : null);
    if (!config) {
      return res.status(404).json({ error: `Fare not configured for ${vehicleType} (${tripType})` });
    }

    const cleanStops = Array.isArray(stops) ? stops.slice(0, 2) : [];
    const route = cleanStops.length
      ? await fareService.getMultiStopRouteDistanceKm([
          { lat: pickupLat, lng: pickupLng },
          ...cleanStops,
          { lat: dropLat, lng: dropLng },
        ])
      : await fareService.getRouteDistanceKm(pickupLat, pickupLng, dropLat, dropLng);
    try {
      assertLocalAreaTrip(tripType, route.distanceKm);
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
    const fare = fareService.calculateFare(config, route.distanceKm, new Date(), {
      rentalHours: req.body?.rentalHours,
    });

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
      paymentMethod: z.enum(['cash', 'upi', 'online']).default('cash'),
      couponCode: z.string().max(30).optional().or(z.literal('')),
      pickupNote: z.string().max(200).optional().or(z.literal('')),
      riderName: z.string().max(100).optional().or(z.literal('')),
      riderPhone: z.string().max(15).optional().or(z.literal('')),
      passengerCount: z.number().int().min(1).max(6).optional(),
      goodsDetails: z.string().max(200).optional().or(z.literal('')),
      scheduledAt: z.string().max(40).optional().or(z.literal('')),
      rentalHours: z.number().int().min(1).max(24).optional(),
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

    const cleanStops = Array.isArray(d.stops) ? d.stops.slice(0, 2) : [];
    const route = cleanStops.length
      ? await fareService.getMultiStopRouteDistanceKm([
          { lat: d.pickupLat, lng: d.pickupLng },
          ...cleanStops,
          { lat: d.dropLat, lng: d.dropLng },
        ])
      : await fareService.getRouteDistanceKm(d.pickupLat, d.pickupLng, d.dropLat, d.dropLng);
    try {
      assertLocalAreaTrip(d.tripType, route.distanceKm);
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
    const fare = fareService.calculateFare(config, route.distanceKm, new Date(), { rentalHours: d.rentalHours });
    const rawFare = fare.estimatedFare;
    const couponEval = d.couponCode ? await evaluateCoupon(d.couponCode, rawFare) : { valid: false, discountAmount: 0 };
    const discountAmount = couponEval.valid ? couponEval.discountAmount : 0;
    const estimatedFare = Math.max(20, rawFare - discountAmount);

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
    const invoiceNumber = `INV-${String(trip.id).slice(0, 8).toUpperCase()}`;
    trip.invoice_number = invoiceNumber;
    trip.fare_breakdown = fare;
    if (couponEval.valid) {
      trip.coupon_code = couponEval.coupon.code;
      trip.discount_amount = discountAmount;
    }
    await db.query(
      `UPDATE trips SET coupon_code = $1, discount_amount = $2, invoice_number = $3, fare_breakdown = $4, rental_hours = $5 WHERE id = $6`,
      [trip.coupon_code || null, discountAmount, invoiceNumber, JSON.stringify(fare), d.rentalHours || null, trip.id]
    );
    if (cleanStops.length) {
      trip.stops = cleanStops;
      await db.query(`UPDATE trips SET stops = $1 WHERE id = $2`, [JSON.stringify(cleanStops), trip.id]);
    }
    await catalogService.recordStatus({
      tripId: trip.id,
      status: 'requested',
      actorRole: 'customer',
      actorId: req.user.id,
      note: 'Searching for driver',
    });
    await catalogService.recordPayment({
      tripId: trip.id,
      customerId: req.user.id,
      amount: estimatedFare,
      method: d.paymentMethod,
      status: d.paymentMethod === 'online' ? 'authorized' : 'pending',
      providerRef: d.paymentMethod === 'online' ? `demo-online-${trip.id.slice(0, 8)}` : null,
    });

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

    const customerRes = await db.query('SELECT id, name, phone, email FROM users WHERE id = $1', [req.user.id]);
    const customerPhone = customerRes.rows[0]?.phone || req.user.phone || d.riderPhone;
    const customerNotify = customerPhone
      ? await notifyPhone(customerPhone, rideBookedText(trip), {
          email: customerRes.rows[0]?.email,
          emailSubject: 'TN Ride booking created',
        })
      : { sms: { ok: false }, whatsapp: { ok: false }, email: { ok: false } };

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
    await catalogService.recordStatus({
      tripId: trip.id,
      status: 'cancelled',
      actorRole: req.user.role,
      actorId: req.user.id,
      note: reason,
    });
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

    const customerRes = await db.query('SELECT phone, email FROM users WHERE id = $1', [req.user.id]);
    const customerPhone = customerRes.rows[0]?.phone || req.user.phone || trip.rider_phone;
    const customerAlert = publicNotifyResult(
      await notifyPhone(customerPhone, tripOtpText(resent.otp), {
        otp: resent.otp,
        otpExpiryMinutes: 1440,
        email: customerRes.rows[0]?.email,
        emailSubject: 'TN Ride trip OTP',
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

router.get('/:id/status-history', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT * FROM trips WHERE id = $1', [req.params.id]);
    const trip = rows[0];
    if (!trip) return res.status(404).json({ error: 'Trip not found' });
    if (req.user.role !== 'admin' && trip.customer_id !== req.user.id && trip.driver_id !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    return res.json({ history: await catalogService.listStatusHistory(trip.id) });
  } catch (err) {
    return next(err);
  }
});

function canAccessTrip(user, trip) {
  return user.role === 'admin' || trip.customer_id === user.id || trip.driver_id === user.id;
}

// Get structured trip invoice
router.get('/:id/invoice', requireAuth, async (req, res, next) => {
  try {
    const loaded = await loadTripInvoice(req.params.id);
    if (!loaded) return res.status(404).json({ error: 'Trip not found' });
    if (!canAccessTrip(req.user, loaded.trip)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const { text, html, share, ...invoice } = loaded.invoice;
    return res.json({ invoice: { ...invoice, text, share } });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/invoice/send', requireAuth, async (req, res, next) => {
  try {
    const loaded = await loadTripInvoice(req.params.id);
    if (!loaded) return res.status(404).json({ error: 'Trip not found' });
    if (!canAccessTrip(req.user, loaded.trip)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const parsed = z
      .object({
        email: z.string().email().optional().or(z.literal('')),
        channels: z.array(z.enum(['email', 'sms', 'whatsapp'])).optional(),
      })
      .safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ error: 'Invalid invoice send request' });

    const sent = await sendTripInvoice(req.params.id, {
      email: parsed.data.email || req.user.email,
      channels: parsed.data.channels,
    });
    return res.json({
      ok: true,
      delivered: sent.delivered,
      invoiceNumber: sent.send.invoiceNumber,
      send: sent.send,
    });
  } catch (err) {
    return next(err);
  }
});

// Public live tracking endpoint (no auth, safe non-PII fields only)
router.get('/public/:id', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT t.*, du.name AS driver_name, du.phone AS driver_phone, d.vehicle_number, d.upi_id AS driver_upi_id
       FROM trips t
       LEFT JOIN users du ON du.id = t.driver_id
       LEFT JOIN drivers d ON d.user_id = t.driver_id
       WHERE t.id = $1`,
      [req.params.id]
    );
    const trip = rows[0];
    if (!trip) return res.status(404).json({ error: 'Trip not found' });
    const tracking = await snapshotForTrip(trip);
    const fare = Number(trip.final_fare || trip.estimated_fare || 0);
    const vpa = trip.driver_upi_id || 'tnride@upi';
    const upiPayUrl = `upi://pay?pa=${encodeURIComponent(vpa)}&pn=${encodeURIComponent('TN Ride')}&am=${fare.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`TN Ride ${trip.invoice_number || trip.id.slice(0, 8)}`)}`;
    return res.json({
      trip: {
        id: trip.id,
        status: trip.status,
        vehicleType: trip.vehicle_type,
        pickupAddress: trip.pickup_address,
        dropAddress: trip.drop_address,
        pickupLat: Number(trip.pickup_lat),
        pickupLng: Number(trip.pickup_lng),
        dropLat: Number(trip.drop_lat),
        dropLng: Number(trip.drop_lng),
        stops: Array.isArray(trip.stops) ? trip.stops : [],
        estimatedKm: Number(trip.estimated_km || 0),
        estimatedFare: Number(trip.estimated_fare || 0),
        finalFare: trip.final_fare ? Number(trip.final_fare) : null,
        driverName: trip.driver_name || null,
        vehicleNumber: trip.vehicle_number || null,
        upiPayUrl,
      },
      tracking,
    });
  } catch (err) {
    return next(err);
  }
});

// In-app driver <-> customer trip chat
router.get('/:id/messages', requireAuth, async (req, res, next) => {
  try {
    const tripRes = await db.query('SELECT id, customer_id, driver_id FROM trips WHERE id = $1', [req.params.id]);
    const trip = tripRes.rows[0];
    if (!trip) return res.status(404).json({ error: 'Trip not found' });
    if (req.user.role !== 'admin' && trip.customer_id !== req.user.id && trip.driver_id !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const { rows } = await db.query(
      'SELECT * FROM trip_messages WHERE trip_id = $1 ORDER BY created_at ASC',
      [trip.id]
    );
    return res.json({ messages: rows });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/messages', requireAuth, async (req, res, next) => {
  try {
    const text = String(req.body?.text || '').trim();
    if (!text || text.length > 500) {
      return res.status(400).json({ error: 'Message must be 1 to 500 characters' });
    }
    const tripRes = await db.query('SELECT id, customer_id, driver_id FROM trips WHERE id = $1', [req.params.id]);
    const trip = tripRes.rows[0];
    if (!trip) return res.status(404).json({ error: 'Trip not found' });
    if (req.user.role !== 'admin' && trip.customer_id !== req.user.id && trip.driver_id !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const userRes = await db.query('SELECT name FROM users WHERE id = $1', [req.user.id]);
    const senderName = userRes.rows[0]?.name || req.user.role;
    const { rows } = await db.query(
      `INSERT INTO trip_messages (trip_id, sender_id, sender_role, sender_name, text)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [trip.id, req.user.id, req.user.role, senderName, text]
    );
    const msg = rows[0];
    const io = getIO();
    io?.to(`trip:${trip.id}`).emit('trip:chat_message', msg);
    if (trip.customer_id) io?.to(`user:${trip.customer_id}`).emit('trip:chat_message', msg);
    if (trip.driver_id) io?.to(`driver:${trip.driver_id}`).emit('trip:chat_message', msg);
    return res.status(201).json({ message: msg });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
