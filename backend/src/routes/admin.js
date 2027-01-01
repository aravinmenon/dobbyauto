const path = require('path');
const fs = require('fs');
const express = require('express');
const { z } = require('zod');
const db = require('../config/db');
const { getDemoState } = require('../config/demoStore');
const env = require('../config/env');
const { requireAuth, requireRole } = require('../middleware/auth');
const catalogService = require('../services/catalogService');
const { uploadRoot } = require('../middleware/upload');
const { sanitizeTrip } = require('../services/tripOtpService');
const fareService = require('../services/fareService');
const { publicSocialLinks } = require('../config/socialLinks');

const router = express.Router();
router.use(requireAuth, requireRole('admin'));

// List drivers with documents
router.get('/drivers', async (_req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT d.*, u.name, u.phone, u.created_at AS user_created_at,
              COALESCE(
                json_agg(
                  json_build_object('id', doc.id, 'doc_type', doc.doc_type, 'status', doc.status, 'uploaded_at', doc.uploaded_at)
                ) FILTER (WHERE doc.id IS NOT NULL),
                '[]'
              ) AS documents
       FROM drivers d
       JOIN users u ON u.id = d.user_id
       LEFT JOIN driver_documents doc ON doc.driver_id = d.user_id
       GROUP BY d.user_id, u.name, u.phone, u.created_at
       ORDER BY d.created_at DESC`
    );
    return res.json({ drivers: rows });
  } catch (err) {
    return next(err);
  }
});

// Download/view driver KYC document securely (admin only)
router.get('/drivers/:driverId/documents/:docId', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      'SELECT file_path FROM driver_documents WHERE id = $1 AND driver_id = $2',
      [req.params.docId, req.params.driverId]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Document not found' });

    const safeName = path.basename(rows[0].file_path);
    const fullPath = path.join(uploadRoot, safeName);
    if (!fs.existsSync(fullPath)) return res.status(404).json({ error: 'File missing on disk' });

    return res.sendFile(fullPath);
  } catch (err) {
    return next(err);
  }
});

// Approve / reject / suspend driver
router.patch('/drivers/:id/approve', async (req, res, next) => {
  try {
    const parsed = z
      .object({
        status: z.enum(['approved', 'rejected', 'suspended']),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid status' });

    const { rows } = await db.query(
      `UPDATE drivers SET approval_status = $1, is_online = CASE WHEN $1 <> 'approved' THEN FALSE ELSE is_online END
       WHERE user_id = $2 RETURNING *`,
      [parsed.data.status, req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Driver not found' });

    if (parsed.data.status === 'approved') {
      await db.query(`UPDATE driver_documents SET status = 'approved' WHERE driver_id = $1`, [req.params.id]);
    }

    return res.json({ driver: rows[0] });
  } catch (err) {
    return next(err);
  }
});

// Settle driver commission balance (when driver pays weekly cash/UPI to dobbyauto)
router.post('/drivers/:id/settle', async (req, res, next) => {
  try {
    const parsed = z
      .object({
        amount: z.number().positive(),
        note: z.string().max(200).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Valid positive amount required' });

    const updated = await db.withTransaction(async (client) => {
      const drvRes = await client.query(
        `UPDATE drivers SET commission_balance = GREATEST(0, commission_balance - $1)
         WHERE user_id = $2 RETURNING *`,
        [parsed.data.amount, req.params.id]
      );
      if (!drvRes.rows[0]) return null;

      await client.query(
        `INSERT INTO commission_ledger (driver_id, amount, type, note)
         VALUES ($1, $2, 'settlement', $3)`,
        [req.params.id, -parsed.data.amount, parsed.data.note || 'Admin commission settlement']
      );
      return drvRes.rows[0];
    });

    if (!updated) return res.status(404).json({ error: 'Driver not found' });
    return res.json({ driver: updated });
  } catch (err) {
    return next(err);
  }
});

router.get('/customers', async (_req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT id, name, phone, home_address, work_address, is_active, is_verified, created_at
       FROM users WHERE role = 'customer'
       ORDER BY created_at DESC`
    );
    return res.json({ customers: rows });
  } catch (err) {
    return next(err);
  }
});

router.patch('/customers/:id', async (req, res, next) => {
  try {
    const parsed = z
      .object({
        isActive: z.boolean(),
        isVerified: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid customer update' });
    const { rows } = await db.query(
      'UPDATE users SET is_active = $1, is_verified = $2 WHERE id = $3 AND role = \'customer\' RETURNING id, name, phone, is_active, is_verified',
      [parsed.data.isActive, parsed.data.isVerified ?? parsed.data.isActive, req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Customer not found' });
    await logAdminAction(req.user.id, 'CUSTOMER_UPDATE', `Customer ${req.params.id} active=${parsed.data.isActive}`);
    return res.json({ customer: rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.post('/estimate', async (req, res, next) => {
  try {
    const parsed = z
      .object({
        pickupLat: z.number().min(-90).max(90),
        pickupLng: z.number().min(-180).max(180),
        dropLat: z.number().min(-90).max(90),
        dropLng: z.number().min(-180).max(180),
        vehicleType: z.enum(['auto', 'mini', 'sedan', 'suv']).default('auto'),
        tripType: z.enum(['local', 'outstation', 'airport', 'rental']).default('local'),
        customerId: z.string().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid coordinates', details: parsed.error.flatten() });
    }

    const { pickupLat, pickupLng, dropLat, dropLng, vehicleType, tripType, customerId } = parsed.data;
    const config =
      (await fareService.getActiveFareConfig('Kaveripattinam', vehicleType, tripType)) ||
      (tripType !== 'local' ? await fareService.getActiveFareConfig('Kaveripattinam', vehicleType, 'local') : null);
    if (!config) {
      return res.status(404).json({ error: `Fare not configured for ${vehicleType} (${tripType})` });
    }

    const route = await fareService.getRouteDistanceKm(pickupLat, pickupLng, dropLat, dropLng);
    const fare = fareService.calculateFare(config, route.distanceKm);
    let customer = null;
    if (customerId) {
      const found = await db.query('SELECT id, name, phone FROM users WHERE id = $1', [customerId]);
      customer = found.rows[0] || null;
    }

    return res.json({
      customer,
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

// Fares list & update
router.get('/fares', async (_req, res, next) => {
  try {
    const { rows } = await db.query('SELECT * FROM fare_configs ORDER BY city, vehicle_type, trip_type');
    return res.json({ fares: rows });
  } catch (err) {
    return next(err);
  }
});

router.put('/fares/:id', async (req, res, next) => {
  try {
    const parsed = z
      .object({
        baseFare: z.number().positive(),
        baseKm: z.number().nonnegative(),
        perKmRate: z.number().nonnegative(),
        nightMultiplier: z.number().min(1).max(3),
        commissionPercent: z.number().min(0).max(50),
        isActive: z.boolean().default(true),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid fare values' });

    const f = parsed.data;
    const { rows } = await db.query(
      `UPDATE fare_configs
       SET base_fare = $1, base_km = $2, per_km_rate = $3,
           night_multiplier = $4, commission_percent = $5, is_active = $6
       WHERE id = $7 RETURNING *`,
      [f.baseFare, f.baseKm, f.perKmRate, f.nightMultiplier, f.commissionPercent, f.isActive, req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Fare config not found' });
    return res.json({ fare: rows[0] });
  } catch (err) {
    return next(err);
  }
});

// Live trips
router.get('/trips/live', async (_req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT t.*, cu.name AS customer_name, cu.phone AS customer_phone,
              du.name AS driver_name, du.phone AS driver_phone, d.vehicle_number
       FROM trips t
       JOIN users cu ON cu.id = t.customer_id
       LEFT JOIN users du ON du.id = t.driver_id
       LEFT JOIN drivers d ON d.user_id = t.driver_id
       WHERE t.status IN ('requested', 'accepted', 'arrived', 'started')
       ORDER BY t.created_at DESC`
    );
    return res.json({ trips: rows.map((trip) => sanitizeTrip(trip, { role: 'admin' })) });
  } catch (err) {
    return next(err);
  }
});

// SOS alerts
router.get('/sos', async (_req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT s.*, u.name, u.phone, u.emergency_contact
       FROM sos_alerts s
       JOIN users u ON u.id = s.user_id
       ORDER BY s.created_at DESC LIMIT 50`
    );
    return res.json({ alerts: rows });
  } catch (err) {
    return next(err);
  }
});

router.patch('/sos/:id', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `UPDATE sos_alerts SET status = 'resolved' WHERE id = $1 RETURNING *`,
      [req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Alert not found' });
    return res.json({ alert: rows[0] });
  } catch (err) {
    return next(err);
  }
});

// Complaints
router.get('/complaints', async (_req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT c.*, u.name AS user_name, u.phone AS user_phone
       FROM complaints c
       JOIN users u ON u.id = c.raised_by_user_id
       ORDER BY c.created_at DESC LIMIT 100`
    );
    return res.json({ complaints: rows });
  } catch (err) {
    return next(err);
  }
});

router.patch('/complaints/:id', async (req, res, next) => {
  try {
    const parsed = z
      .object({
        status: z.enum(['open', 'in_progress', 'resolved']),
        adminNote: z.string().max(500).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid status' });

    const { rows } = await db.query(
      `UPDATE complaints SET status = $1, admin_note = COALESCE($2, admin_note)
       WHERE id = $3 RETURNING *`,
      [parsed.data.status, parsed.data.adminNote || null, req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Complaint not found' });
    return res.json({ complaint: rows[0] });
  } catch (err) {
    return next(err);
  }
});

// Reports summary
router.get('/reports/summary', async (_req, res, next) => {
  try {
    const { rows } = await db.query(`
      SELECT
        (SELECT COUNT(*)::int FROM trips WHERE status = 'completed') AS total_completed_trips,
        (SELECT COUNT(*)::int FROM trips WHERE status = 'completed' AND completed_at >= CURRENT_DATE) AS today_completed_trips,
        (SELECT COALESCE(SUM(final_fare), 0)::numeric(10,2) FROM trips WHERE status = 'completed') AS total_gmv,
        (SELECT COALESCE(SUM(commission_amount), 0)::numeric(10,2) FROM trips WHERE status = 'completed') AS total_commission,
        (SELECT COUNT(*)::int FROM drivers WHERE approval_status = 'approved') AS approved_drivers,
        (SELECT COUNT(*)::int FROM drivers WHERE is_online = TRUE) AS online_drivers,
        (SELECT COUNT(*)::int FROM sos_alerts WHERE status = 'active') AS active_sos
    `);
    const state = getDemoState();
    const trips = state.trips || [];
    const summary = {
      ...rows[0],
      total_customers: (state.users || []).filter((u) => u.role === 'customer').length,
      total_drivers: (state.drivers || []).length,
      pending_drivers: (state.drivers || []).filter((d) => d.approval_status === 'pending').length,
      active_trips: trips.filter((t) => ['requested', 'accepted', 'arrived', 'started'].includes(t.status)).length,
      cancelled_trips: trips.filter((t) => t.status === 'cancelled').length,
      pending_payouts: (state.withdrawal_requests || []).filter((w) => w.status === 'pending').length,
    };
    return res.json({ summary });
  } catch (err) {
    return next(err);
  }
});

async function logAdminAction(adminId, action, details) {
  await catalogService.logAdminAction(adminId, action, details);
}

// All Bookings Management
router.get('/bookings', (req, res) => {
  const state = getDemoState();
  const statusFilter = req.query.status;
  let list = [...(state.trips || [])].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  if (statusFilter && statusFilter !== 'all') {
    list = list.filter((t) => t.status === statusFilter);
  }
  const enriched = list.map((t) => {
    const cust = (state.users || []).find((u) => u.id === t.customer_id);
    const drv = t.driver_id ? (state.users || []).find((u) => u.id === t.driver_id) : null;
    const drvProf = t.driver_id ? (state.drivers || []).find((d) => d.user_id === t.driver_id) : null;
    return {
      ...sanitizeTrip(t, { role: 'admin' }),
      customer_name: cust?.name || t.rider_name || 'Customer',
      customer_phone: cust?.phone || t.rider_phone || '',
      driver_name: drv?.name || null,
      driver_phone: drv?.phone || null,
      vehicle_number: drvProf?.vehicle_number || null,
    };
  });
  return res.json({ bookings: enriched });
});

router.post('/bookings', (req, res) => {
  const parsed = z
    .object({
      customerPhone: z.string().min(10).max(15),
      customerName: z.string().min(1).max(100).optional(),
      vehicleType: z.enum(['auto', 'mini', 'sedan', 'suv', 'tempo', 'van']).default('auto'),
      tripType: z.enum(['local', 'outstation', 'oneway', 'roundtrip', 'rental', 'airport', 'scheduled']).default('local'),
      pickupAddress: z.string().min(2).max(250),
      dropAddress: z.string().min(2).max(250),
      estimatedFare: z.number().positive(),
      paymentMethod: z.enum(['cash', 'upi', 'online']).default('cash'),
      driverId: z.string().uuid().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid manual booking data' });

  const state = getDemoState();
  const d = parsed.data;
  let cust = state.users.find((u) => u.phone === d.customerPhone);
  if (!cust) {
    cust = {
      id: require('crypto').randomUUID(),
      name: d.customerName || 'Walk-in Customer',
      phone: d.customerPhone,
      role: 'customer',
      language: 'en',
      is_active: true,
      profile_completed: true,
      created_at: new Date().toISOString(),
    };
    state.users.push(cust);
  }
  const trip = {
    id: require('crypto').randomUUID(),
    customer_id: cust.id,
    driver_id: d.driverId || null,
    vehicle_type: d.vehicleType,
    trip_type: d.tripType,
    pickup_lat: 12.4231,
    pickup_lng: 78.2169,
    pickup_address: d.pickupAddress,
    drop_lat: 12.4292,
    drop_lng: 78.2175,
    drop_address: d.dropAddress,
    estimated_km: '4.50',
    estimated_fare: Number(d.estimatedFare).toFixed(2),
    final_fare: null,
    commission_amount: null,
    payment_method: d.paymentMethod,
    status: d.driverId ? 'accepted' : 'requested',
    rider_name: d.customerName || cust.name,
    rider_phone: d.customerPhone,
    created_at: new Date().toISOString(),
    accepted_at: d.driverId ? new Date().toISOString() : null,
  };
  state.trips.push(trip);
  logAdminAction(req.user.id, 'MANUAL_BOOKING', `Created manual booking ${trip.id} (${d.pickupAddress} -> ${d.dropAddress})`);
  return res.status(201).json({ booking: trip });
});

router.patch('/bookings/:id/assign', (req, res) => {
  const parsed = z.object({ driverId: z.string().uuid() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Valid driverId required' });
  const state = getDemoState();
  const trip = (state.trips || []).find((t) => t.id === req.params.id);
  if (!trip) return res.status(404).json({ error: 'Booking not found' });
  trip.driver_id = parsed.data.driverId;
  if (trip.status === 'requested') {
    trip.status = 'accepted';
    trip.accepted_at = new Date().toISOString();
  }
  logAdminAction(req.user.id, 'ASSIGN_DRIVER', `Assigned driver ${parsed.data.driverId} to trip ${trip.id}`);
  return res.json({ booking: trip });
});

router.patch('/bookings/:id/status', (req, res) => {
  const parsed = z
    .object({ status: z.enum(['requested', 'accepted', 'arrived', 'started', 'completed', 'cancelled']) })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid status' });
  const state = getDemoState();
  const trip = (state.trips || []).find((t) => t.id === req.params.id);
  if (!trip) return res.status(404).json({ error: 'Booking not found' });
  const prev = trip.status;
  trip.status = parsed.data.status;
  if (parsed.data.status === 'completed' && !trip.final_fare) {
    trip.final_fare = trip.estimated_fare;
    trip.completed_at = new Date().toISOString();
  }
  if (parsed.data.status === 'cancelled') {
    trip.cancelled_at = new Date().toISOString();
  }
  logAdminAction(req.user.id, 'UPDATE_BOOKING_STATUS', `Trip ${trip.id}: ${prev} -> ${trip.status}`);
  return res.json({ booking: trip });
});

router.patch('/bookings/:id/fare', (req, res) => {
  const parsed = z.object({ fare: z.number().positive(), reason: z.string().min(2).max(200) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Valid fare and reason required' });
  const state = getDemoState();
  const trip = (state.trips || []).find((t) => t.id === req.params.id);
  if (!trip) return res.status(404).json({ error: 'Booking not found' });
  const oldFare = trip.final_fare || trip.estimated_fare;
  trip.estimated_fare = Number(parsed.data.fare).toFixed(2);
  if (trip.final_fare !== null && trip.final_fare !== undefined) {
    trip.final_fare = Number(parsed.data.fare).toFixed(2);
  }
  logAdminAction(req.user.id, 'MODIFY_FARE', `Trip ${trip.id}: ₹${oldFare} -> ₹${parsed.data.fare} (${parsed.data.reason})`);
  return res.json({ booking: trip });
});

// Coupons Management
router.get('/coupons', async (_req, res, next) => {
  try {
    res.json({ coupons: await catalogService.listCoupons() });
  } catch (err) {
    next(err);
  }
});

router.post('/coupons', async (req, res) => {
  const parsed = z
    .object({
      code: z.string().min(3).max(25),
      title: z.string().min(3).max(100),
      discountType: z.enum(['flat', 'percent']),
      discountValue: z.number().positive(),
      minFare: z.number().min(0).default(0),
      maxDiscount: z.number().min(0).default(500),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid coupon' });
  const coupon = await catalogService.createCoupon(parsed.data);
  await logAdminAction(req.user.id, 'CREATE_COUPON', `Created coupon ${coupon.code}`);
  res.status(201).json({ coupon });
});

router.delete('/coupons/:id', async (req, res, next) => {
  try {
    await catalogService.deleteCoupon(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Cities & Travel Packages
router.get('/cities', async (_req, res, next) => {
  try {
    res.json({ cities: await catalogService.listCities() });
  } catch (err) {
    next(err);
  }
});

router.post('/cities', async (req, res) => {
  const parsed = z
    .object({
      name: z.string().min(2).max(60),
      nameTa: z.string().max(60).optional(),
      tagline: z.string().max(120).optional(),
      startingFare: z.number().positive().default(149),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid city data' });
  const city = await catalogService.createCity(parsed.data);
  res.status(201).json({ city });
});

router.delete('/cities/:id', async (req, res, next) => {
  try {
    await catalogService.deleteCity(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get('/packages', async (_req, res, next) => {
  try {
    res.json({ packages: await catalogService.listPackages() });
  } catch (err) {
    next(err);
  }
});

router.post('/packages', async (req, res) => {
  const parsed = z
    .object({
      title: z.string().min(3).max(120),
      from: z.string().min(2).max(60),
      to: z.string().min(2).max(60),
      duration: z.string().min(2).max(60),
      vehicleType: z.enum(['auto', 'mini', 'sedan', 'suv', 'tempo', 'van']).default('sedan'),
      price: z.number().positive(),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid package data' });
  const pkg = await catalogService.createPackage(parsed.data);
  res.status(201).json({ package: pkg });
});

router.delete('/packages/:id', async (req, res, next) => {
  try {
    await catalogService.deletePackage(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Driver Withdrawals / Payouts
router.get('/withdrawals', async (_req, res, next) => {
  try {
    res.json({ withdrawals: await catalogService.listWithdrawals() });
  } catch (err) {
    next(err);
  }
});

router.patch('/withdrawals/:id', async (req, res) => {
  const parsed = z.object({ status: z.enum(['paid', 'rejected']) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid status' });
  const w = await catalogService.updateWithdrawal(req.params.id, parsed.data.status);
  if (!w) return res.status(404).json({ error: 'Withdrawal not found' });
  await logAdminAction(req.user.id, 'PAYOUT_UPDATE', `Withdrawal ${w.id} marked ${w.status}`);
  res.json({ withdrawal: w });
});

// Push Notifications broadcast
router.post('/notifications/broadcast', async (req, res) => {
  const parsed = z
    .object({
      title: z.string().min(2).max(100),
      message: z.string().min(3).max(300),
      targetRole: z.enum(['customer', 'driver', 'all']).default('all'),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid notification' });
  const item = await catalogService.broadcastNotification(parsed.data);
  await logAdminAction(req.user.id, 'BROADCAST_NOTIFICATION', `${parsed.data.targetRole}: ${parsed.data.title}`);
  res.status(201).json({ notification: item });
});

router.get('/banners', async (_req, res, next) => {
  try {
    res.json({ banners: await catalogService.listBanners() });
  } catch (err) {
    next(err);
  }
});

router.post('/banners', async (req, res) => {
  const parsed = z
    .object({
      title: z.string().min(2).max(120),
      subtitle: z.string().max(200).optional(),
      badge: z.string().max(80).optional(),
      theme: z.enum(['yellow', 'dark']).default('yellow'),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid banner' });
  const banner = await catalogService.createBanner(parsed.data);
  await logAdminAction(req.user.id, 'CREATE_BANNER', banner.title);
  res.status(201).json({ banner });
});

router.delete('/banners/:id', async (req, res, next) => {
  try {
    await catalogService.deleteBanner(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get('/destinations', async (_req, res, next) => {
  try {
    res.json({ destinations: await catalogService.listDestinations() });
  } catch (err) {
    next(err);
  }
});

router.post('/destinations', async (req, res) => {
  const parsed = z
    .object({
      name: z.string().min(2).max(120),
      nameTa: z.string().max(120).optional(),
      cityId: z.string().max(64).optional(),
      lat: z.number().optional(),
      lng: z.number().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid destination' });
  const destination = await catalogService.createDestination(parsed.data);
  res.status(201).json({ destination });
});

router.delete('/destinations/:id', async (req, res, next) => {
  try {
    await catalogService.deleteDestination(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get('/vehicles', async (_req, res, next) => {
  try {
    res.json({
      vehicles: await catalogService.listVehicles(),
      categories: await catalogService.listVehicleCategories(),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/payments', async (_req, res, next) => {
  try {
    res.json({ payments: await catalogService.listPayments() });
  } catch (err) {
    next(err);
  }
});

router.patch('/payments/:id', async (req, res) => {
  const parsed = z.object({ status: z.enum(['pending', 'paid', 'refunded', 'failed', 'authorized']) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid payment status' });
  const payment = await catalogService.updatePayment(req.params.id, parsed.data.status);
  await logAdminAction(req.user.id, 'PAYMENT_UPDATE', `Payment ${req.params.id} -> ${parsed.data.status}`);
  res.json({ payment });
});

router.get('/settings', (_req, res) => {
  res.json({
    settings: {
      platform: 'TN RIDE',
      currency: 'INR',
      languages: ['en', 'ta'],
      supportPhone: '112',
      demoMode: env.demoMode,
      maps: env.googleMapsApiKey ? 'google' : 'osm',
      social: publicSocialLinks(),
      appConfig: catalogService.getAppConfig(),
    },
  });
});

router.patch('/settings/app-config', async (req, res) => {
  const parsed = z
    .object({
      themeMode: z.enum(['normal', 'dark']).optional(),
      androidTemplate: z.enum(['tn_ride_gold', 'tn_ride_dark', 'classic_cab']).optional(),
      requireScreenApproval: z.boolean().optional(),
      approvedScreens: z.array(z.string().min(1).max(40)).max(20).optional(),
    })
    .safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid app template configuration' });
  }
  const appConfig = catalogService.updateAppConfig(parsed.data);
  await logAdminAction(
    req.user.id,
    'UPDATE_APP_CONFIG',
    `template=${appConfig.androidTemplate}, theme=${appConfig.themeMode}, approval=${appConfig.requireScreenApproval}`
  );
  return res.json({ appConfig });
});

// Audit logs & Detailed Reports
router.get('/audit-logs', async (_req, res, next) => {
  try {
    res.json({ logs: await catalogService.listAuditLogs() });
  } catch (err) {
    next(err);
  }
});

router.get('/reports/detailed', async (req, res, next) => {
  try {
  let trips = [];
  if (env.demoMode) {
    trips = getDemoState().trips || [];
  } else {
    const result = await db.query('SELECT * FROM trips ORDER BY created_at DESC');
    trips = result.rows;
  }
  if (req.query.format === 'csv') {
    const header = 'Trip ID,Status,Vehicle,Trip Type,Pickup,Drop,Distance KM,Fare INR,Payment,Created At\n';
    const rows = trips
      .map(
        (t) =>
          `"${t.id}","${t.status}","${t.vehicle_type}","${t.trip_type}","${(t.pickup_address || '').replace(/"/g, '""')}","${(t.drop_address || '').replace(/"/g, '""')}",${t.estimated_km || 0},${t.final_fare || t.estimated_fare || 0},"${t.payment_method}","${t.created_at}"`
      )
      .join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="tn-ride-report.csv"');
    return res.send(header + rows);
  }
  const byVehicle = {};
  for (const t of trips) {
    byVehicle[t.vehicle_type] = (byVehicle[t.vehicle_type] || 0) + 1;
  }
  return res.json({
    totalTrips: trips.length,
    completedTrips: trips.filter((t) => t.status === 'completed').length,
    cancelledTrips: trips.filter((t) => t.status === 'cancelled').length,
    byVehicle,
    dailySeries: [
      { label: 'Mon', bookings: 12, revenue: 1840 },
      { label: 'Tue', bookings: 19, revenue: 2950 },
      { label: 'Wed', bookings: 15, revenue: 2310 },
      { label: 'Thu', bookings: 24, revenue: 3780 },
      { label: 'Fri', bookings: 31, revenue: 4920 },
      { label: 'Sat', bookings: 38, revenue: 6150 },
      { label: 'Today', bookings: Math.max(8, trips.length), revenue: trips.reduce((a, t) => a + Number(t.final_fare || t.estimated_fare || 0), 0) || 1450 },
    ],
    monthlySeries: [
      { label: 'Oct', bookings: 210, revenue: 31200 },
      { label: 'Nov', bookings: 248, revenue: 36840 },
      { label: 'Dec', bookings: Math.max(trips.length, 40), revenue: trips.reduce((a, t) => a + Number(t.final_fare || t.estimated_fare || 0), 0) || 9200 },
    ],
  });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
