const crypto = require('crypto');
const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const db = require('../config/db');
const env = require('../config/env');
const { requireAuth } = require('../middleware/auth');
const catalogService = require('../services/catalogService');
const { notifyPhone, publicNotifyResult, providerStatus } = require('../services/notifyService');

const router = express.Router();

// 5-minute OTP store (use Redis in multi-instance production)
const otpStore = new Map();

function normalizePhone(raw) {
  return String(raw || '').replace(/\D/g, '').slice(-10);
}

// Send 4-digit OTP over SMS and WhatsApp (live APIs or free demo fallback)
router.post('/send-otp', async (req, res) => {
  const phone = normalizePhone(req.body?.phone);
  if (phone.length !== 10) {
    return res.status(400).json({ error: 'Enter a valid 10-digit mobile number' });
  }

  const otp = String(crypto.randomInt(1000, 10000));
  otpStore.set(phone, { otp, expiresAt: Date.now() + 5 * 60 * 1000 });

  const text = `Your TN Ride OTP is ${otp}. Valid for 5 minutes.`;
  const notify = await notifyPhone(phone, text, { otp, otpExpiryMinutes: 5 });

  const status = providerStatus();
  const liveDelivered = notify.liveSms || notify.liveWhatsApp;
  const delivered = notify.sms.ok || notify.whatsapp.ok;
  const requireLiveDelivery = status.notifyMode === 'live' || env.nodeEnv === 'production';
  if (requireLiveDelivery && !liveDelivered) {
    return res.status(502).json({
      error: notify.sms.error || notify.whatsapp.error || 'Live OTP delivery failed. Add SMS or WhatsApp API keys.',
      notify: publicNotifyResult(notify),
    });
  }
  if (!delivered && env.authMode !== 'dev' && !env.demoMode) {
    return res.status(502).json({ error: notify.sms.error || notify.whatsapp.error || 'OTP delivery failed' });
  }

  const liveBits = [
    notify.liveSms ? 'SMS' : null,
    notify.liveWhatsApp ? 'WhatsApp' : null,
  ].filter(Boolean);

  return res.json({
    ok: true,
    provider: notify.sms.provider,
    whatsappProvider: notify.whatsapp.provider,
    liveSms: notify.liveSms,
    liveWhatsApp: notify.liveWhatsApp,
    phone,
    message: liveBits.length
      ? `4-digit OTP sent to +91 ${phone} by ${liveBits.join(' and ')}`
      : `OTP requested for +91 ${phone}`,
    notify: publicNotifyResult(notify),
    whatsappReady: status.whatsappReady,
    ...(env.demoMode || env.authMode === 'dev' || process.env.NODE_ENV === 'test'
      ? {
          demoOtp: otp,
          demoSmsText: notify.liveSms
            ? `Live SMS sent to +91 ${phone}`
            : `SMS from TN-RIDE: Your 4-digit OTP is ${otp}`,
          demoWhatsAppText: notify.liveWhatsApp
            ? `Live WhatsApp sent to +91 ${phone}`
            : `WhatsApp from TN-RIDE: Your 4-digit OTP is ${otp}`,
        }
      : {}),
  });
});

const phoneLoginSchema = z.object({
  phone: z.string().min(10).max(15),
  name: z.string().min(1).max(100).optional(),
  role: z.enum(['customer', 'driver']).default('customer'),
  language: z.enum(['en', 'ta']).default('ta'),
  otp: z.string().optional(),
  googleIdToken: z.string().optional(),
});

function signToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role, phone: user.phone, language: user.language },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

function needsProfile(user) {
  if (!user || user.role !== 'customer') return false;
  if (user.profile_completed) return false;
  const name = String(user.name || '').trim();
  return !name || name === 'User' || name === 'Rider';
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    email: user.email,
    role: user.role,
    language: user.language,
    emergency_contact: user.emergency_contact,
    profile_completed: Boolean(user.profile_completed) || !needsProfile(user),
    home_address: user.home_address || null,
    home_lat: user.home_lat == null ? null : Number(user.home_lat),
    home_lng: user.home_lng == null ? null : Number(user.home_lng),
    work_address: user.work_address || null,
    work_lat: user.work_lat == null ? null : Number(user.work_lat),
    work_lng: user.work_lng == null ? null : Number(user.work_lng),
    needsProfile: needsProfile(user),
  };
}

async function verifyGoogleToken(idToken) {
  if (!env.googleClientId || !idToken) return null;
  const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
  if (!res.ok) return null;
  const data = await res.json();
  if (data.aud !== env.googleClientId) return null;
  return data;
}

// Customer & Driver login/signup
router.post('/login', async (req, res, next) => {
  try {
    const parsed = phoneLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
    }

    const { phone, name, role, language, otp, googleIdToken } = parsed.data;
    let verifiedEmail = null;
    let verifiedName = name;

    if (googleIdToken) {
      const gUser = await verifyGoogleToken(googleIdToken);
      if (!gUser) {
        return res.status(401).json({ error: 'Invalid Google sign-in token' });
      }
      verifiedEmail = gUser.email || null;
      verifiedName = verifiedName || gUser.name || 'User';
    } else if (env.authMode === 'dev') {
      const norm = normalizePhone(phone);
      const saved = otpStore.get(norm);
      const hasLiveOtp = Boolean(saved && saved.expiresAt > Date.now());
      const isRealOtpMatch = hasLiveOtp && saved.otp === otp;
      const isDevFallback = !hasLiveOtp && (otp === '1234' || otp === '123456');
      if (!isRealOtpMatch && !isDevFallback) {
        return res.status(401).json({ error: 'Invalid or expired 4-digit OTP' });
      }
      if (isRealOtpMatch) otpStore.delete(norm);
    } else {
      return res.status(400).json({ error: 'Google Sign-In token required in production mode' });
    }

    const existing = await db.query('SELECT * FROM users WHERE phone = $1', [phone]);
    let user = existing.rows[0];

    if (!user) {
      const inserted = await db.query(
        `INSERT INTO users (name, phone, email, role, language)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, name, phone, email, role, language, emergency_contact, is_active, created_at`,
        [verifiedName || 'User', phone, verifiedEmail, role, language]
      );
      user = inserted.rows[0];
    } else if (!user.is_active) {
      return res.status(403).json({ error: 'Account is deactivated' });
    }

    const token = signToken(user);
    return res.json({
      token,
      user: publicUser(user),
      needsProfile: needsProfile(user),
    });
  } catch (err) {
    return next(err);
  }
});

// One-time Admin bootstrap (only works when NO admin exists yet)
router.post('/admin-setup', async (req, res, next) => {
  try {
    const schema = z.object({
      name: z.string().min(2).max(100),
      phone: z.string().min(10).max(15),
      password: z.string().min(8).max(100),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
    }

    const countRes = await db.query(`SELECT COUNT(*)::int AS cnt FROM users WHERE role = 'admin'`);
    if (countRes.rows[0].cnt > 0) {
      return res.status(403).json({ error: 'Admin already configured' });
    }

    const hash = await bcrypt.hash(parsed.data.password, 12);
    const { rows } = await db.query(
      `INSERT INTO users (name, phone, password_hash, role, language)
       VALUES ($1, $2, $3, 'admin', 'en')
       RETURNING id, name, phone, role, language`,
      [parsed.data.name, parsed.data.phone, hash]
    );
    const admin = rows[0];
    return res.status(201).json({ token: signToken(admin), user: admin });
  } catch (err) {
    return next(err);
  }
});

// Admin password login
router.post('/admin-login', async (req, res, next) => {
  try {
    const schema = z.object({
      phone: z.string().min(10).max(15),
      password: z.string().min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }

    const { rows } = await db.query(
      `SELECT id, name, phone, password_hash, role, language, is_active
       FROM users WHERE phone = $1 AND role = 'admin'`,
      [parsed.data.phone]
    );
    const admin = rows[0];
    if (!admin || !admin.password_hash) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const match = await bcrypt.compare(parsed.data.password, admin.password_hash);
    if (!match || !admin.is_active) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    return res.json({
      token: signToken(admin),
      user: {
        id: admin.id,
        name: admin.name,
        phone: admin.phone,
        role: admin.role,
        language: admin.language,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT * FROM users WHERE id = $1`,
      [req.user.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'User not found' });
    return res.json({ user: publicUser(rows[0]), needsProfile: needsProfile(rows[0]) });
  } catch (err) {
    return next(err);
  }
});

router.patch('/language', requireAuth, async (req, res, next) => {
  try {
    const parsed = z.object({ language: z.enum(['en', 'ta']) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid language' });

    await db.query('UPDATE users SET language = $1 WHERE id = $2', [parsed.data.language, req.user.id]);
    return res.json({ language: parsed.data.language });
  } catch (err) {
    return next(err);
  }
});

router.patch('/fcm-token', requireAuth, async (req, res, next) => {
  try {
    const parsed = z.object({ fcmToken: z.string().min(10) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid FCM token' });

    await db.query('UPDATE users SET fcm_token = $1 WHERE id = $2', [parsed.data.fcmToken, req.user.id]);
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.patch('/profile', requireAuth, async (req, res, next) => {
  try {
    const placeSchema = z
      .object({
        address: z.string().min(2).max(250),
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
      })
      .nullable()
      .optional();
    const parsed = z
      .object({
        name: z.string().min(2).max(100),
        email: z.string().email().max(150).optional().or(z.literal('')),
        emergencyContact: z.string().max(15).optional().or(z.literal('')),
        home: placeSchema,
        work: placeSchema,
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Enter your name to create the account' });
    }

    const emergency = String(parsed.data.emergencyContact || '').replace(/\D/g, '').slice(-10);
    if (parsed.data.emergencyContact && emergency.length !== 10) {
      return res.status(400).json({ error: 'Enter a valid 10-digit emergency contact' });
    }

    const home = parsed.data.home || null;
    const work = parsed.data.work || null;
    const { rows } = await db.query(
      `UPDATE users SET name = $1, email = $2, emergency_contact = $3, profile_completed = TRUE,
              home_address = $4, home_lat = $5, home_lng = $6,
              work_address = $7, work_lat = $8, work_lng = $9
       WHERE id = $10
       RETURNING *`,
      [
        parsed.data.name.trim(),
        parsed.data.email ? parsed.data.email.trim() : null,
        emergency || null,
        home?.address || null,
        home?.lat ?? null,
        home?.lng ?? null,
        work?.address || null,
        work?.lat ?? null,
        work?.lng ?? null,
        req.user.id,
      ]
    );
    if (!rows[0]) return res.status(404).json({ error: 'User not found' });
    return res.json({ user: publicUser(rows[0]), needsProfile: false });
  } catch (err) {
    return next(err);
  }
});

router.patch('/emergency-contact', requireAuth, async (req, res, next) => {
  try {
    const parsed = z.object({ emergencyContact: z.string().min(10).max(15) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid phone number' });

    await db.query('UPDATE users SET emergency_contact = $1 WHERE id = $2', [
      parsed.data.emergencyContact,
      req.user.id,
    ]);
    return res.json({ emergencyContact: parsed.data.emergencyContact });
  } catch (err) {
    return next(err);
  }
});

router.get('/notifications', requireAuth, async (req, res, next) => {
  try {
    return res.json({ notifications: await catalogService.listNotifications(req.user) });
  } catch (err) {
    return next(err);
  }
});

router.post('/notifications/read', requireAuth, async (req, res, next) => {
  try {
    await catalogService.markNotificationsRead(req.user);
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.get('/favourites', requireAuth, async (req, res, next) => {
  try {
    return res.json({ favourites: await catalogService.listFavourites(req.user.id) });
  } catch (err) {
    return next(err);
  }
});

router.post('/favourites', requireAuth, async (req, res, next) => {
  try {
    const parsed = z
      .object({
        label: z.string().min(1).max(40),
        address: z.string().min(2).max(250),
        lat: z.number().optional(),
        lng: z.number().optional(),
        isFavourite: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid saved place' });
    const favourite = await catalogService.addFavourite(req.user.id, parsed.data);
    return res.status(201).json({ favourite });
  } catch (err) {
    return next(err);
  }
});

router.delete('/favourites/:id', requireAuth, async (req, res, next) => {
  try {
    await catalogService.deleteFavourite(req.user.id, req.params.id);
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.post('/admin-forgot', async (req, res) => {
  const phone = normalizePhone(req.body?.phone);
  if (phone.length !== 10) return res.status(400).json({ error: 'Enter a valid 10-digit mobile number' });
  const { rows } = await db.query(`SELECT id FROM users WHERE phone = $1 AND role = 'admin'`, [phone]);
  if (!rows[0]) return res.status(404).json({ error: 'Admin account not found' });
  const otp = env.authMode === 'dev' ? '1234' : String(crypto.randomInt(1000, 10000));
  otpStore.set(`reset:${phone}`, { otp, expiresAt: Date.now() + 5 * 60 * 1000 });
  const sent = await notifyPhone(phone, `TN RIDE admin password reset OTP is ${otp}`);
  return res.json({ ok: true, demoOtp: env.authMode === 'dev' ? otp : undefined, notify: publicNotifyResult(sent) });
});

router.post('/admin-reset', async (req, res, next) => {
  try {
    const parsed = z
      .object({
        phone: z.string().min(10).max(15),
        otp: z.string().min(4).max(6),
        newPassword: z.string().min(8).max(72),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid reset details' });
    const phone = normalizePhone(parsed.data.phone);
    const record = otpStore.get(`reset:${phone}`);
    if (!record || record.expiresAt < Date.now() || record.otp !== parsed.data.otp) {
      return res.status(400).json({ error: 'Invalid or expired OTP' });
    }
    const { rows } = await db.query(`SELECT id FROM users WHERE phone = $1 AND role = 'admin'`, [phone]);
    if (!rows[0]) return res.status(404).json({ error: 'Admin account not found' });
    const hash = await bcrypt.hash(parsed.data.newPassword, 10);
    await db.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, rows[0].id]);
    otpStore.delete(`reset:${phone}`);
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
