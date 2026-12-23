const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../config/db');

const OTP_LENGTH = 6;
const MAX_ATTEMPTS = 5;
const MAX_RESENDS = 3;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_TTL_MS = 24 * 60 * 60 * 1000;

function notifyMode() {
  return String(process.env.NOTIFY_MODE || 'mock').toLowerCase();
}

function isMockNotify() {
  return notifyMode() !== 'live' || process.env.NODE_ENV === 'test';
}

function generateTripOtp() {
  return String(crypto.randomInt(0, 10 ** OTP_LENGTH)).padStart(OTP_LENGTH, '0');
}

async function hashOtp(otp) {
  return bcrypt.hash(String(otp), 10);
}

async function otpMatches(otp, hash) {
  if (!hash) return false;
  return bcrypt.compare(String(otp), hash);
}

function expiresAtFromNow() {
  return new Date(Date.now() + MAX_TTL_MS).toISOString();
}

function isExpired(trip) {
  if (!trip?.ride_otp_expires_at) return true;
  return new Date(trip.ride_otp_expires_at).getTime() <= Date.now();
}

function sanitizeTrip(trip, { role } = {}) {
  if (!trip) return trip;
  const {
    ride_otp_hash: _hash,
    ride_otp: otp,
    ...safe
  } = trip;
  if (role === 'customer' && isMockNotify() && otp) {
    return { ...safe, ride_otp: otp };
  }
  return safe;
}

async function issueTripOtp(tripId, { resendCount = 0 } = {}) {
  const otp = generateTripOtp();
  const hash = await hashOtp(otp);
  const expiresAt = expiresAtFromNow();
  const storedOtp = isMockNotify() ? otp : null;
  const { rows } = await db.query(
    `UPDATE trips SET
       ride_otp = $1,
       ride_otp_hash = $2,
       ride_otp_expires_at = $3,
       ride_otp_attempts = 0,
       ride_otp_locked = FALSE,
       ride_otp_used = FALSE,
       ride_otp_resend_count = $4,
       ride_otp_last_sent_at = NOW()
     WHERE id = $5
     RETURNING *`,
    [storedOtp, hash, expiresAt, resendCount, tripId]
  );
  return { trip: rows[0], otp };
}

async function invalidateTripOtp(tripId) {
  await db.query(
    `UPDATE trips SET ride_otp_used = TRUE, ride_otp = NULL WHERE id = $1`,
    [tripId]
  );
}

async function verifyTripOtp(trip, otp) {
  if (!trip) return { ok: false, status: 404, error: 'Trip not found' };
  if (trip.ride_otp_used) {
    return { ok: false, status: 409, error: 'OTP already used' };
  }
  if (!['accepted', 'arrived'].includes(trip.status)) {
    return { ok: false, status: 400, error: 'Trip cannot be started' };
  }
  if (trip.ride_otp_locked) {
    return { ok: false, status: 423, error: 'OTP locked after too many wrong attempts' };
  }
  if (isExpired(trip) || trip.status === 'cancelled') {
    return { ok: false, status: 410, error: 'OTP expired' };
  }
  if (!/^\d{6}$/.test(String(otp || ''))) {
    return { ok: false, status: 400, error: '6-digit Ride OTP is required' };
  }

  const match = await otpMatches(otp, trip.ride_otp_hash);
  if (!match) {
    const attempts = Number(trip.ride_otp_attempts || 0) + 1;
    const locked = attempts >= MAX_ATTEMPTS;
    await db.query(
      `UPDATE trips SET ride_otp_attempts = $1, ride_otp_locked = $2 WHERE id = $3`,
      [attempts, locked, trip.id]
    );
    return {
      ok: false,
      status: locked ? 423 : 401,
      error: locked ? 'OTP locked after too many wrong attempts' : 'Incorrect Ride OTP',
      attemptsRemaining: Math.max(0, MAX_ATTEMPTS - attempts),
    };
  }

  await db.query(`UPDATE trips SET ride_otp_used = TRUE, ride_otp = NULL WHERE id = $1`, [trip.id]);
  return { ok: true };
}

async function resendTripOtp(trip) {
  if (!trip) return { ok: false, status: 404, error: 'Trip not found' };
  if (!['accepted', 'arrived'].includes(trip.status)) {
    return { ok: false, status: 400, error: 'OTP can be resent only before the trip starts' };
  }
  if (trip.ride_otp_used) {
    return { ok: false, status: 409, error: 'OTP already used' };
  }
  const resendCount = Number(trip.ride_otp_resend_count || 0);
  if (resendCount >= MAX_RESENDS) {
    return { ok: false, status: 429, error: 'OTP resend limit reached' };
  }
  const lastSent = trip.ride_otp_last_sent_at ? new Date(trip.ride_otp_last_sent_at).getTime() : 0;
  const waitMs = RESEND_COOLDOWN_MS - (Date.now() - lastSent);
  if (waitMs > 0) {
    return {
      ok: false,
      status: 429,
      error: `Wait ${Math.ceil(waitMs / 1000)} seconds before resending OTP`,
      retryAfterSec: Math.ceil(waitMs / 1000),
    };
  }
  const issued = await issueTripOtp(trip.id, { resendCount: resendCount + 1 });
  return { ok: true, ...issued };
}

module.exports = {
  OTP_LENGTH,
  MAX_ATTEMPTS,
  MAX_RESENDS,
  notifyMode,
  isMockNotify,
  generateTripOtp,
  sanitizeTrip,
  issueTripOtp,
  invalidateTripOtp,
  verifyTripOtp,
  resendTripOtp,
};
