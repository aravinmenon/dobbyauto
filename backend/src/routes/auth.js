const crypto = require('crypto');
const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const db = require('../config/db');
const env = require('../config/env');
const { publicSocialLinks } = require('../config/socialLinks');
const { requireAuth } = require('../middleware/auth');
const catalogService = require('../services/catalogService');
const { notifyPhone, publicNotifyResult, providerStatus } = require('../services/notifyService');
const { isValidEmail, normalizeEmail } = require('../services/emailService');

const router = express.Router();

// 5-minute OTP store (use Redis in multi-instance production)
const otpStore = new Map();

function normalizePhone(raw) {
  return String(raw || '').replace(/\D/g, '').slice(-10);
}

function isTestEnv() {
  return process.env.NODE_ENV === 'test';
}

function allowTestOtpBypass() {
  return isTestEnv() && env.authMode === 'dev';
}

function requireLiveOtpDelivery() {
  if (isTestEnv() || env.demoMode) return false;
  const status = providerStatus();
  return status.notifyMode === 'live' || env.nodeEnv === 'production';
}

const LIVE_WHATSAPP_LINK = 'https://dobbyauto.onrender.com/notify/whatsapp';
const LIVE_EMAIL_SETUP = 'https://dobbyauto.onrender.com/setup/email';

function otpDeliveryError(notify) {
  const smsError = notify.sms?.error || '';
  const whatsappError = notify.whatsapp?.error || '';
  const emailError = notify.email?.error || '';
  const raw = `${smsError} ${whatsappError} ${emailError}`.trim();
  const reasons = [];
  if (/credit is insufficient/i.test(smsError)) reasons.push('Textplate SMS credits are empty');
  if (/100 INR/i.test(smsError)) reasons.push('Fast2SMS needs a Rs.100 recharge');
  if (/No enabled device/i.test(smsError)) reasons.push('textbee has no Android SMS phone');
  if (/not linked|scan the QR|pairing code/i.test(whatsappError)) {
    reasons.push(`link free WhatsApp at ${LIVE_WHATSAPP_LINK}`);
  }
  if (notify.email?.skipped) {
    reasons.push(`enter your email on login for free OTP, then set Gmail SMTP at ${LIVE_EMAIL_SETUP}`);
  } else if (emailError) {
    reasons.push(`${emailError}. Free Gmail SMTP setup: ${LIVE_EMAIL_SETUP}`);
  }
  if (reasons.length) {
    return `Could not send live OTP. ${reasons.join('. ')}. Then tap Get OTP again.`;
  }
  if (/credit is insufficient/i.test(raw) || /100 INR/i.test(raw) || /No enabled device/i.test(raw)) {
    return `Could not send live OTP. Link free WhatsApp at ${LIVE_WHATSAPP_LINK}, add Textplate credits, recharge Fast2SMS with Rs.100, connect an Android SMS phone, or add SMTP email at ${LIVE_EMAIL_SETUP}.`;
  }
  return raw || `Live OTP delivery failed. Add SMS, WhatsApp, or SMTP email settings at ${LIVE_EMAIL_SETUP}.`;
}

function testOtpPayload(otp, phone, notify) {
  if (!isTestEnv() && !env.demoMode) return {};
  return {
    demoOtp: otp,
    demoSmsText: notify.liveSms
      ? `Live SMS sent to +91 ${phone}`
      : `SMS from TN-RIDE: Your 4-digit OTP is ${otp}`,
    demoWhatsAppText: notify.liveWhatsApp
      ? `Live WhatsApp sent to +91 ${phone}`
      : `WhatsApp from TN-RIDE: Your 4-digit OTP is ${otp}`,
  };
}

// Send 4-digit OTP over SMS and WhatsApp
router.post('/send-otp', async (req, res) => {
  const phone = normalizePhone(req.body?.phone);
  if (phone.length !== 10) {
    return res.status(400).json({ error: 'Enter a valid 10-digit mobile number' });
  }

  const otp = String(crypto.randomInt(1000, 10000));
  otpStore.set(phone, { otp, expiresAt: Date.now() + 5 * 60 * 1000 });

  const text = `Your TN Ride OTP is ${otp}. Valid for 5 minutes.`;
  const requestedEmail = isValidEmail(req.body?.email) ? normalizeEmail(req.body.email) : '';
  const userRes = await db.query('SELECT * FROM users WHERE phone = $1', [phone]);
  const email = requestedEmail || userRes.rows[0]?.email || '';
  const notify = await notifyPhone(phone, text, {
    otp,
    otpExpiryMinutes: 5,
    email,
    emailSubject: 'TN Ride login OTP',
  });

  const status = providerStatus();
  const liveDelivered = notify.liveSms || notify.liveWhatsApp || notify.liveEmail;
  const delivered = notify.sms.ok || notify.whatsapp.ok || notify.email?.ok;
  if (requireLiveOtpDelivery() && !liveDelivered) {
    otpStore.delete(phone);
    return res.status(502).json({
      error: otpDeliveryError(notify),
      notify: publicNotifyResult(notify),
    });
  }
  if (!delivered && !env.demoMode) {
    otpStore.delete(phone);
    return res.status(502).json({ error: otpDeliveryError(notify) });
  }

  const liveBits = [
    notify.liveSms ? 'SMS' : null,
    notify.liveWhatsApp ? 'WhatsApp' : null,
    notify.liveEmail ? 'Email' : null,
  ].filter(Boolean);

  return res.json({
    ok: true,
    provider: notify.sms.provider,
    whatsappProvider: notify.whatsapp.provider,
    liveSms: notify.liveSms,
    liveWhatsApp: notify.liveWhatsApp,
    liveEmail: notify.liveEmail,
    emailSent: Boolean(notify.email?.ok),
    phone,
    message: liveBits.length
      ? `4-digit OTP sent to +91 ${phone} by ${liveBits.join(' and ')}`
      : `OTP sent to +91 ${phone}`,
    notify: publicNotifyResult(notify),
    whatsappReady: status.whatsappReady,
    ...testOtpPayload(otp, phone, notify),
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
  const phone = String(user.phone || '').replace(/\D/g, '').slice(-10);
  if (phone.length !== 10) return true;
  if (user.profile_completed) return false;
  const name = String(user.name || '').trim();
  return !name || name === 'User' || name === 'Rider';
}

function publicUser(user) {
  const hasPassword = Boolean(user.password_hash);
  return {
    id: user.id,
    name: user.name,
    username: user.username || null,
    phone: user.phone,
    email: user.email,
    role: user.role,
    language: user.language,
    auth_provider: user.auth_provider || 'phone',
    avatar_url: user.avatar_url || null,
    emergency_contact: user.emergency_contact,
    hasPassword,
    needsCredentials: !user.username || !hasPassword,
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

async function verifyGoogleToken(idToken, accessToken) {
  if (idToken) {
    const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
    if (!res.ok) return null;
    const data = await res.json();
    if (env.googleClientId && data.aud !== env.googleClientId) return null;
    return {
      providerUserId: data.sub,
      email: data.email || null,
      name: data.name || data.given_name || 'User',
      avatarUrl: data.picture || null,
    };
  }
  if (accessToken) {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data.sub) return null;
    return {
      providerUserId: data.sub,
      email: data.email || null,
      name: data.name || data.given_name || 'User',
      avatarUrl: data.picture || null,
    };
  }
  return null;
}

async function verifyFacebookToken(accessToken) {
  if (!accessToken) return null;
  if (env.facebookAppId && env.facebookAppSecret) {
    const appToken = `${env.facebookAppId}|${env.facebookAppSecret}`;
    const dbg = await fetch(
      `https://graph.facebook.com/debug_token?input_token=${encodeURIComponent(accessToken)}&access_token=${encodeURIComponent(appToken)}`
    );
    if (!dbg.ok) return null;
    const dbgData = await dbg.json();
    if (!dbgData?.data?.is_valid || String(dbgData.data.app_id) !== String(env.facebookAppId)) {
      return null;
    }
  }
  const res = await fetch(
    `https://graph.facebook.com/me?fields=id,name,email,picture.type(large)&access_token=${encodeURIComponent(accessToken)}`
  );
  if (!res.ok) return null;
  const data = await res.json();
  if (!data?.id) return null;
  return {
    providerUserId: String(data.id),
    email: data.email || null,
    name: data.name || 'User',
    avatarUrl: data.picture?.data?.url || null,
  };
}

router.get('/social-config', (_req, res) => {
  res.json({
    googleClientId: env.googleClientId || null,
    facebookAppId: env.facebookAppId || null,
    googleEnabled: Boolean(env.googleClientId),
    facebookEnabled: Boolean(env.facebookAppId),
    demoSocialLogin: env.demoMode || env.authMode === 'dev',
    ...publicSocialLinks(),
  });
});

const socialLoginSchema = z.object({
  provider: z.enum(['google', 'facebook']),
  idToken: z.string().optional(),
  accessToken: z.string().optional(),
  role: z.enum(['customer', 'driver']).default('customer'),
  language: z.enum(['en', 'ta']).default('ta'),
  demoProfile: z
    .object({
      name: z.string().min(1).max(100),
      email: z.string().email().optional(),
      phone: z.string().max(15).optional(),
    })
    .optional(),
});

router.post('/social', async (req, res, next) => {
  try {
    const parsed = socialLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid social login payload', details: parsed.error.flatten() });
    }

    const { provider, idToken, accessToken, role, language, demoProfile } = parsed.data;
    let profile = null;

    if (provider === 'google' && (idToken || accessToken)) {
      profile = await verifyGoogleToken(idToken, accessToken);
      if (!profile) return res.status(401).json({ error: 'Invalid Google sign-in token' });
    } else if (provider === 'facebook' && accessToken) {
      profile = await verifyFacebookToken(accessToken);
      if (!profile) return res.status(401).json({ error: 'Invalid Facebook sign-in token' });
    } else if ((env.demoMode || env.authMode === 'dev') && demoProfile) {
      const seed = (demoProfile.email || demoProfile.name).toLowerCase().replace(/[^a-z0-9]+/g, '_');
      profile = {
        providerUserId: `demo_${provider}_${seed}`,
        email: demoProfile.email || null,
        name: demoProfile.name,
        phone: demoProfile.phone ? normalizePhone(demoProfile.phone) : null,
        avatarUrl: null,
      };
    } else {
      return res.status(400).json({
        error: `${provider === 'google' ? 'Google' : 'Facebook'} OAuth token is required`,
      });
    }

    let existing = await db.query(
      'SELECT * FROM users WHERE auth_provider = $1 AND provider_user_id = $2',
      [provider, profile.providerUserId]
    );
    let user = existing.rows[0];

    if (!user && profile.email) {
      const byEmail = await db.query('SELECT * FROM users WHERE LOWER(email) = LOWER($1)', [profile.email]);
      if (byEmail.rows[0]) {
        const updated = await db.query(
          `UPDATE users SET auth_provider = $1, provider_user_id = $2, avatar_url = COALESCE($3, avatar_url), name = COALESCE(NULLIF(name, 'User'), $4) WHERE id = $5 RETURNING *`,
          [provider, profile.providerUserId, profile.avatarUrl, profile.name, byEmail.rows[0].id]
        );
        user = updated.rows[0] || byEmail.rows[0];
      }
    }

    if (!user) {
      const cleanPhone = profile.phone && profile.phone.length === 10 ? profile.phone : null;
      const profileCompleted = Boolean(profile.name && profile.name !== 'User' && cleanPhone);
      const inserted = await db.query(
        `INSERT INTO users (name, phone, email, role, language, auth_provider, provider_user_id, avatar_url, profile_completed)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id, name, phone, email, role, language, auth_provider, avatar_url, emergency_contact, profile_completed, is_active, created_at`,
        [
          profile.name || 'User',
          cleanPhone,
          profile.email,
          role,
          language,
          provider,
          profile.providerUserId,
          profile.avatarUrl,
          profileCompleted,
        ]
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
      needsCredentials: !user.username || !user.password_hash,
    });
  } catch (err) {
    return next(err);
  }
});

const passwordLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `${req.ip}:${String(req.body?.username || '').toLowerCase()}`,
  message: { error: 'Too many failed login attempts. Try again in 15 minutes.' },
});

const usernameSchema = z
  .string()
  .trim()
  .min(3, 'Username must be at least 3 characters')
  .max(32, 'Username must be at most 32 characters')
  .regex(/^[a-zA-Z0-9_.-]+$/, 'Username may only contain letters, numbers, _, ., -');

router.post('/set-credentials', requireAuth, async (req, res, next) => {
  try {
    const schema = z.object({
      username: usernameSchema,
      password: z.string().min(8, 'Password must be at least 8 characters').max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid username or password' });
    }
    const cleanUsername = parsed.data.username.trim();
    const dup = await db.query('SELECT * FROM users WHERE LOWER(username) = LOWER($1) AND id <> $2', [
      cleanUsername,
      req.user.id,
    ]);
    if (dup.rows[0]) {
      return res.status(409).json({ error: 'Username is already taken' });
    }
    const hash = await bcrypt.hash(parsed.data.password, 10);
    const { rows } = await db.query(
      'UPDATE users SET username = $1, password_hash = $2 WHERE id = $3 RETURNING *',
      [cleanUsername, hash, req.user.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'User not found' });
    return res.json({
      token: signToken(rows[0]),
      user: publicUser(rows[0]),
      needsProfile: needsProfile(rows[0]),
      needsCredentials: false,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/password-login', passwordLoginLimiter, async (req, res, next) => {
  try {
    const schema = z.object({
      username: z.string().trim().min(1),
      password: z.string().min(1),
      role: z.enum(['customer', 'driver']).default('customer'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Username and password are required' });
    }
    const { username, password, role } = parsed.data;
    const phoneLogin = normalizePhone(username);
    let user = null;
    if (phoneLogin.length === 10) {
      const byPhone = await db.query('SELECT * FROM users WHERE phone = $1', [phoneLogin]);
      user = byPhone.rows[0] || null;
    }
    if (!user) {
      const byName = await db.query('SELECT * FROM users WHERE LOWER(username) = LOWER($1)', [username]);
      user = byName.rows[0] || null;
    }
    if (!user || !user.password_hash || user.role !== role) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }
    if (!user.is_active) {
      return res.status(403).json({ error: 'Account is deactivated' });
    }
    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }
    return res.json({
      token: signToken(user),
      user: publicUser(user),
      needsProfile: needsProfile(user),
      needsCredentials: false,
    });
  } catch (err) {
    return next(err);
  }
});

// Unified common password login for customer, driver, and admin
router.post('/common-password-login', passwordLoginLimiter, async (req, res, next) => {
  try {
    const parsed = z
      .object({
        username: z.string().trim().min(1),
        password: z.string().min(1),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Username/mobile and password are required' });
    }
    const { username, password } = parsed.data;
    const phoneLogin = normalizePhone(username);
    let user = null;
    if (phoneLogin.length === 10) {
      const byPhone = await db.query('SELECT * FROM users WHERE phone = $1', [phoneLogin]);
      user = byPhone.rows[0] || null;
    }
    if (!user) {
      const byName = await db.query('SELECT * FROM users WHERE LOWER(username) = LOWER($1)', [username]);
      user = byName.rows[0] || null;
    }
    if (!user || !user.password_hash) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }
    if (!user.is_active) {
      return res.status(403).json({ error: 'Account is deactivated' });
    }
    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }
    const redirectPath = user.role === 'admin' ? '/admin' : user.role === 'driver' ? '/driver' : '/';
    return res.json({
      token: signToken(user),
      user: publicUser(user),
      role: user.role,
      redirectPath,
    });
  } catch (err) {
    return next(err);
  }
});

// Unified common OTP login for customer, driver, and admin
router.post('/common-login', async (req, res, next) => {
  try {
    const parsed = z
      .object({
        phone: z.string().min(8).max(20),
        otp: z.string().min(4).max(6),
        language: z.enum(['en', 'ta']).default('en'),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid mobile number and 4-digit OTP are required' });
    }
    const normPhone = normalizePhone(parsed.data.phone);
    if (normPhone.length !== 10) {
      return res.status(400).json({ error: 'Enter a valid 10-digit mobile number' });
    }
    const saved = otpStore.get(normPhone);
    const hasLiveOtp = Boolean(saved && saved.expiresAt > Date.now());
    const isRealOtpMatch = hasLiveOtp && saved.otp === String(parsed.data.otp || '');
    const isTestFallback = allowTestOtpBypass() && !hasLiveOtp && (parsed.data.otp === '1234' || parsed.data.otp === '123456');
    if (!isRealOtpMatch && !isTestFallback) {
      return res.status(401).json({ error: 'Invalid or expired 4-digit OTP' });
    }
    if (isRealOtpMatch) otpStore.delete(normPhone);

    const existing = await db.query('SELECT * FROM users WHERE phone = $1', [normPhone]);
    let user = existing.rows[0];
    if (!user) {
      const inserted = await db.query(
        `INSERT INTO users (name, phone, email, role, language)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, name, phone, email, role, language, emergency_contact, is_active, created_at`,
        ['User', normPhone, null, 'customer', parsed.data.language]
      );
      user = inserted.rows[0];
    } else if (!user.is_active) {
      return res.status(403).json({ error: 'Account is deactivated' });
    }
    const redirectPath = user.role === 'admin' ? '/admin' : user.role === 'driver' ? '/driver' : '/';
    return res.json({
      token: signToken(user),
      user: publicUser(user),
      role: user.role,
      redirectPath,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/reset-password', async (req, res, next) => {
  try {
    const schema = z.object({
      phone: z.string().min(10).max(15),
      otp: z.string().min(4).max(6),
      newPassword: z.string().min(8, 'Password must be at least 8 characters').max(128),
      role: z.enum(['customer', 'driver']).default('customer'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reset request' });
    }
    const normPhone = normalizePhone(parsed.data.phone);
    const saved = otpStore.get(normPhone);
    const hasLiveOtp = Boolean(saved && saved.expiresAt > Date.now());
    const isRealOtpMatch = hasLiveOtp && saved.otp === String(parsed.data.otp);
    const isTestFallback = allowTestOtpBypass() && !hasLiveOtp && (parsed.data.otp === '1234' || parsed.data.otp === '123456');
    if (!isRealOtpMatch && !isTestFallback) {
      return res.status(401).json({ error: 'Invalid or expired 4-digit OTP' });
    }
    if (isRealOtpMatch) otpStore.delete(normPhone);

    const { rows } = await db.query('SELECT * FROM users WHERE phone = $1', [normPhone]);
    const user = rows[0];
    if (!user || user.role !== parsed.data.role) {
      return res.status(404).json({ error: 'Account not found for this mobile number' });
    }
    const hash = await bcrypt.hash(parsed.data.newPassword, 10);
    await db.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, user.id]);
    return res.json({ ok: true, message: 'Password updated. You can now log in with your username and password.' });
  } catch (err) {
    return next(err);
  }
});

router.patch('/change-password', requireAuth, async (req, res, next) => {
  try {
    const schema = z.object({
      currentPassword: z.string().min(1),
      newPassword: z.string().min(8, 'Password must be at least 8 characters').max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password' });
    }
    const { rows } = await db.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
    const user = rows[0];
    if (!user || !user.password_hash) {
      return res.status(400).json({ error: 'Set a username and password first' });
    }
    const ok = await bcrypt.compare(parsed.data.currentPassword, user.password_hash);
    if (!ok) return res.status(401).json({ error: 'Current password is incorrect' });
    const hash = await bcrypt.hash(parsed.data.newPassword, 10);
    await db.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, user.id]);
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.patch('/change-phone', requireAuth, async (req, res, next) => {
  try {
    const schema = z.object({
      phone: z.string().min(10).max(15),
      otp: z.string().min(4).max(6),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Valid mobile number and OTP are required' });
    const normPhone = normalizePhone(parsed.data.phone);
    if (normPhone.length !== 10) return res.status(400).json({ error: 'Enter a valid 10-digit mobile number' });

    const saved = otpStore.get(normPhone);
    const hasLiveOtp = Boolean(saved && saved.expiresAt > Date.now());
    const isRealOtpMatch = hasLiveOtp && saved.otp === String(parsed.data.otp);
    const isTestFallback = allowTestOtpBypass() && !hasLiveOtp && (parsed.data.otp === '1234' || parsed.data.otp === '123456');
    if (!isRealOtpMatch && !isTestFallback) {
      return res.status(401).json({ error: 'Invalid or expired 4-digit OTP' });
    }
    if (isRealOtpMatch) otpStore.delete(normPhone);

    const taken = await db.query('SELECT id FROM users WHERE phone = $1 AND id <> $2 LIMIT 1', [normPhone, req.user.id]);
    if (taken.rows[0]) {
      return res.status(409).json({ error: 'This mobile number is already used by another account' });
    }
    const { rows } = await db.query('UPDATE users SET phone = $1 WHERE id = $2 RETURNING *', [normPhone, req.user.id]);
    if (!rows[0]) return res.status(404).json({ error: 'User not found' });
    return res.json({ token: signToken(rows[0]), user: publicUser(rows[0]) });
  } catch (err) {
    return next(err);
  }
});

router.patch('/avatar', requireAuth, async (req, res, next) => {
  try {
    const avatarUrl = String(req.body?.avatarUrl || '').trim();
    if (!avatarUrl || avatarUrl.length > 200000) {
      return res.status(400).json({ error: 'Invalid photo data' });
    }
    const { rows } = await db.query('UPDATE users SET avatar_url = $1 WHERE id = $2 RETURNING *', [
      avatarUrl,
      req.user.id,
    ]);
    if (!rows[0]) return res.status(404).json({ error: 'User not found' });
    return res.json({ user: publicUser(rows[0]) });
  } catch (err) {
    return next(err);
  }
});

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

    const normPhone = normalizePhone(phone);

    if (googleIdToken) {
      const gUser = await verifyGoogleToken(googleIdToken);
      if (!gUser) {
        return res.status(401).json({ error: 'Invalid Google sign-in token' });
      }
      verifiedEmail = gUser.email || null;
      verifiedName = verifiedName || gUser.name || 'User';
    } else {
      if (normPhone.length !== 10) {
        return res.status(400).json({ error: 'Enter a valid 10-digit mobile number' });
      }
      const saved = otpStore.get(normPhone);
      const hasLiveOtp = Boolean(saved && saved.expiresAt > Date.now());
      const isRealOtpMatch = hasLiveOtp && saved.otp === String(otp || '');
      const isTestFallback = allowTestOtpBypass() && !hasLiveOtp && (otp === '1234' || otp === '123456');
      if (!isRealOtpMatch && !isTestFallback) {
        return res.status(401).json({ error: 'Invalid or expired 4-digit OTP' });
      }
      if (isRealOtpMatch) otpStore.delete(normPhone);
    }

    const existing = await db.query('SELECT * FROM users WHERE phone = $1', [normPhone]);
    let user = existing.rows[0];

    if (!user) {
      const inserted = await db.query(
        `INSERT INTO users (name, phone, email, role, language)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, name, phone, email, role, language, emergency_contact, is_active, created_at`,
        [verifiedName || 'User', normPhone, verifiedEmail, role, language]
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
      needsCredentials: !user.username || !user.password_hash,
    });
  } catch (err) {
    return next(err);
  }
});

// Driver registration (always creates/updates driver with pending admin approval)
router.post('/driver-register', async (req, res, next) => {
  try {
    const parsed = z
      .object({
        name: z.string().trim().min(2).max(80),
        phone: z.string().min(8).max(20),
        email: z.string().email().optional().or(z.literal('')),
        otp: z.string().min(4).max(6),
        vehicleType: z.enum(['auto', 'mini', 'sedan', 'suv', 'tempo', 'van']).default('auto'),
        vehicleNumber: z.string().trim().min(5).max(30),
        licenseNumber: z.string().trim().min(5).max(40),
        vehicleModel: z.string().trim().max(80).optional(),
        username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9_.-]+$/).optional().or(z.literal('')),
        password: z.string().min(8).max(128).optional().or(z.literal('')),
        language: z.enum(['en', 'ta']).default('en'),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid driver registration details', details: parsed.error.flatten() });
    }

    const d = parsed.data;
    const normPhone = normalizePhone(d.phone);
    if (normPhone.length !== 10) {
      return res.status(400).json({ error: 'Enter a valid 10-digit mobile number' });
    }

    const saved = otpStore.get(normPhone);
    const hasLiveOtp = Boolean(saved && saved.expiresAt > Date.now());
    const isRealOtpMatch = hasLiveOtp && saved.otp === String(d.otp || '');
    const isTestFallback = allowTestOtpBypass() && !hasLiveOtp && (d.otp === '1234' || d.otp === '123456');
    if (!isRealOtpMatch && !isTestFallback) {
      return res.status(401).json({ error: 'Invalid or expired 4-digit OTP' });
    }
    if (isRealOtpMatch) otpStore.delete(normPhone);

    const existingUserRes = await db.query('SELECT * FROM users WHERE phone = $1', [normPhone]);
    let user = existingUserRes.rows[0];
    if (user && !user.is_active) {
      return res.status(403).json({ error: 'Account is deactivated' });
    }

    const normUsername = d.username ? d.username.toLowerCase() : null;
    if (normUsername) {
      const taken = await db.query('SELECT id FROM users WHERE LOWER(username) = LOWER($1)', [normUsername]);
      if (taken.rows[0] && (!user || taken.rows[0].id !== user.id)) {
        return res.status(409).json({ error: 'Username is already taken' });
      }
    }

    const passwordHash = d.password ? await bcrypt.hash(d.password, 10) : null;
    if (!user) {
      const inserted = await db.query(
        `INSERT INTO users (name, phone, email, role, language)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [d.name, normPhone, d.email || null, 'driver', d.language]
      );
      user = inserted.rows[0];
    } else {
      const updated = await db.query(
        `UPDATE users SET name = $1, email = COALESCE(NULLIF($2, ''), email), role = 'driver', language = $3 WHERE id = $4 RETURNING *`,
        [d.name, d.email || '', d.language, user.id]
      );
      user = updated.rows[0] || user;
    }

    if (normUsername && passwordHash) {
      await db.query('UPDATE users SET username = $1, password_hash = $2 WHERE id = $3', [
        normUsername,
        passwordHash,
        user.id,
      ]);
      user.username = normUsername;
      user.password_hash = passwordHash;
    }

    const drvRes = await db.query(
      `INSERT INTO drivers (user_id, vehicle_type, vehicle_number, license_number, upi_id)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id) DO UPDATE SET
         vehicle_type = EXCLUDED.vehicle_type,
         vehicle_number = EXCLUDED.vehicle_number,
         license_number = EXCLUDED.license_number
       RETURNING *`,
      [user.id, d.vehicleType, d.vehicleNumber.toUpperCase(), d.licenseNumber.toUpperCase(), null]
    );
    const driver = drvRes.rows[0];
    if (driver) {
      driver.approval_status = driver.approval_status || 'pending';
      driver.is_online = false;
      if (d.vehicleModel) driver.vehicle_model = d.vehicleModel;
    }

    const token = signToken(user);
    return res.status(201).json({
      token,
      user: publicUser(user),
      driver,
      approvalStatus: driver?.approval_status || 'pending',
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

    const adminPhone = normalizePhone(parsed.data.phone);
    const { rows } = await db.query(
      `SELECT id, name, phone, password_hash, role, language, is_active
       FROM users WHERE phone = $1 AND role = 'admin'`,
      [adminPhone]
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
    return res.json({
      user: publicUser(rows[0]),
      needsProfile: needsProfile(rows[0]),
      needsCredentials: !rows[0].username || !rows[0].password_hash,
    });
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
        phone: z.string().max(15).optional().or(z.literal('')),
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
    const nextPhone = String(parsed.data.phone || '').replace(/\D/g, '').slice(-10);
    if (parsed.data.phone && nextPhone.length !== 10) {
      return res.status(400).json({ error: 'Enter a valid 10-digit mobile number' });
    }
    if (nextPhone.length === 10) {
      const taken = await db.query('SELECT id FROM users WHERE phone = $1 AND id <> $2 LIMIT 1', [
        nextPhone,
        req.user.id,
      ]);
      if (taken.rows[0]) {
        return res.status(409).json({ error: 'This mobile number is already used by another account' });
      }
    }

    const home = parsed.data.home || null;
    const work = parsed.data.work || null;
    const { rows } = await db.query(
      `UPDATE users SET name = $1, email = $2, emergency_contact = $3, phone = COALESCE($11, phone), profile_completed = TRUE,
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
        nextPhone.length === 10 ? nextPhone : null,
      ]
    );
    if (!rows[0]) return res.status(404).json({ error: 'User not found' });
    if (needsProfile(rows[0])) {
      return res.status(400).json({ error: 'Add your 10-digit mobile number to finish the account' });
    }
    return res.json({ token: signToken(rows[0]), user: publicUser(rows[0]), needsProfile: false });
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

// Book Same / Favorite Driver (RedTaxi / Uber / Rapido concept)
router.get('/favorite-drivers', requireAuth, async (req, res, next) => {
  try {
    const { getDemoState } = require('../config/demoStore');
    const redisSvc = require('../config/redis');
    const state = getDemoState();
    state.favorite_drivers = state.favorite_drivers || [];
    const saved = state.favorite_drivers.filter((f) => f.customerId === req.user.id);
    const drivers = [];
    for (const entry of saved) {
      const userRes = await db.query('SELECT id, name, phone FROM users WHERE id = $1', [entry.driverId]);
      const drvRes = await db.query('SELECT * FROM drivers WHERE user_id = $1', [entry.driverId]);
      const u = userRes.rows[0];
      const d = drvRes.rows[0];
      if (!u || !d) continue;
      const meta = await redisSvc.getDriverMeta(d.user_id);
      drivers.push({
        driverId: d.user_id,
        name: u.name || 'Driver',
        phone: u.phone || null,
        vehicleType: d.vehicle_type,
        vehicleNumber: d.vehicle_number,
        vehicleModel: d.vehicle_model || null,
        ratingAvg: Number(d.rating_avg || 5),
        approvalStatus: d.approval_status,
        isOnline: Boolean(d.is_online),
        isBusy: Boolean(meta?.activeTripId),
        savedAt: entry.createdAt,
      });
    }
    return res.json({ drivers });
  } catch (err) {
    return next(err);
  }
});

router.post('/favorite-drivers', requireAuth, async (req, res, next) => {
  try {
    const parsed = z.object({ driverId: z.string().min(1) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid driverId' });
    const { getDemoState } = require('../config/demoStore');
    const state = getDemoState();
    state.favorite_drivers = state.favorite_drivers || [];
    const exists = state.favorite_drivers.find(
      (f) => f.customerId === req.user.id && f.driverId === parsed.data.driverId
    );
    if (!exists) {
      state.favorite_drivers.unshift({
        customerId: req.user.id,
        driverId: parsed.data.driverId,
        createdAt: new Date().toISOString(),
      });
    }
    return res.status(201).json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.delete('/favorite-drivers/:driverId', requireAuth, async (req, res, next) => {
  try {
    const { getDemoState } = require('../config/demoStore');
    const state = getDemoState();
    state.favorite_drivers = (state.favorite_drivers || []).filter(
      (f) => !(f.customerId === req.user.id && f.driverId === req.params.driverId)
    );
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.post('/admin-forgot', async (req, res) => {
  const phone = normalizePhone(req.body?.phone);
  if (phone.length !== 10) return res.status(400).json({ error: 'Enter a valid 10-digit mobile number' });
  const { rows } = await db.query(`SELECT id, email FROM users WHERE phone = $1 AND role = 'admin'`, [phone]);
  if (!rows[0]) return res.status(404).json({ error: 'Admin account not found' });
  const otp = allowTestOtpBypass() ? '1234' : String(crypto.randomInt(1000, 10000));
  otpStore.set(`reset:${phone}`, { otp, expiresAt: Date.now() + 5 * 60 * 1000 });
  const sent = await notifyPhone(phone, `TN RIDE admin password reset OTP is ${otp}`, {
    otp,
    otpExpiryMinutes: 5,
    email: rows[0].email,
    emailSubject: 'TN Ride admin reset OTP',
  });
  const liveDelivered = sent.liveSms || sent.liveWhatsApp || sent.liveEmail;
  const delivered = sent.sms.ok || sent.whatsapp.ok || sent.email?.ok;
  if ((requireLiveOtpDelivery() && !liveDelivered) || !delivered) {
    otpStore.delete(`reset:${phone}`);
    return res.status(502).json({
      error: otpDeliveryError(sent),
      notify: publicNotifyResult(sent),
    });
  }
  return res.json({
    ok: true,
    message: `OTP sent to +91 ${phone}`,
    ...(isTestEnv() ? { demoOtp: otp } : {}),
    notify: publicNotifyResult(sent),
  });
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
