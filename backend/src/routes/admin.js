const path = require('path');
const fs = require('fs');
const express = require('express');
const { z } = require('zod');
const db = require('../config/db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { uploadRoot } = require('../middleware/upload');
const { sanitizeTrip } = require('../services/tripOtpService');
const fareService = require('../services/fareService');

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
      `SELECT id, name, phone, home_address, work_address, created_at
       FROM users WHERE role = 'customer'
       ORDER BY created_at DESC`
    );
    return res.json({ customers: rows });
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
    return res.json({ summary: rows[0] });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
