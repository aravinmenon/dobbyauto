const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.NODE_ENV = 'test';
process.env.DEMO_MODE = 'true';
process.env.AUTH_MODE = 'dev';
process.env.NOTIFY_MODE = 'mock';
process.env.JWT_SECRET = 'test_secret_key_for_unit_tests_only_12345';
process.env.FREE_SMS = 'false';
process.env.FREE_WHATSAPP_GATEWAY = 'false';
process.env.TEXTBELT_API_KEY = '';

const app = require('../src/app');
const { initSocket } = require('../src/services/socketService');
const { resetDemoState, getDemoState } = require('../src/config/demoStore');

let server;
let baseUrl;

test.before(async () => {
  resetDemoState();
  server = http.createServer(app);
  initSocket(server);
  await new Promise((resolve) => server.listen(0, resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json();
  return { status: res.status, data };
}

async function login(phone, role) {
  const res = await api('/api/v1/auth/login', {
    method: 'POST',
    body: { phone, name: role === 'driver' ? 'Senthil Kumar' : 'Rider', role, otp: '123456' },
  });
  assert.equal(res.status, 200);
  return res.data.token;
}

async function bookAndAccept(customerPhone) {
  const custToken = await login(customerPhone, 'customer');
  const drvToken = await login('9111111111', 'driver');
  const book = await api('/api/v1/trips', {
    method: 'POST',
    token: custToken,
    body: {
      pickupLat: 12.4231,
      pickupLng: 78.2169,
      pickupAddress: 'Kaveripattinam Bus Stand',
      dropLat: 12.4292,
      dropLng: 78.2175,
      dropAddress: 'Krishnagiri Road Junction',
      vehicleType: 'auto',
      tripType: 'local',
      paymentMethod: 'cash',
    },
  });
  assert.equal(book.status, 201);
  assert.equal(book.data.trip.ride_otp, undefined);

  const accept = await api(`/api/v1/driver/trips/${book.data.trip.id}/accept`, {
    method: 'POST',
    token: drvToken,
  });
  assert.equal(accept.status, 200);
  assert.equal(accept.data.trip.ride_otp, undefined);
  assert.equal(accept.data.trip.ride_otp_hash, undefined);

  const active = await api('/api/v1/trips/active', { token: custToken });
  assert.equal(active.status, 200);
  assert.equal(String(active.data.trip.ride_otp).length, 6);

  return {
    custToken,
    drvToken,
    tripId: book.data.trip.id,
    otp: active.data.trip.ride_otp,
  };
}

async function cancelTrip(ctx) {
  await api(`/api/v1/trips/${ctx.tripId}/cancel`, {
    method: 'POST',
    token: ctx.custToken,
    body: { reason: 'cleanup' },
  });
}

test('trip OTP rejects wrong, expired, locked, and reused codes', async () => {
  const wrongCtx = await bookAndAccept('9811111111');
  const bad = await api(`/api/v1/driver/trips/${wrongCtx.tripId}/verify-otp`, {
    method: 'POST',
    token: wrongCtx.drvToken,
    body: { otp: '000000' },
  });
  assert.equal(bad.status, 401);
  await cancelTrip(wrongCtx);

  const expiredCtx = await bookAndAccept('9822222222');
  const expiredTrip = getDemoState().trips.find((row) => row.id === expiredCtx.tripId);
  expiredTrip.ride_otp_expires_at = new Date(Date.now() - 1000).toISOString();
  const expired = await api(`/api/v1/driver/trips/${expiredCtx.tripId}/verify-otp`, {
    method: 'POST',
    token: expiredCtx.drvToken,
    body: { otp: expiredCtx.otp },
  });
  assert.equal(expired.status, 410);
  await cancelTrip(expiredCtx);

  const lockedCtx = await bookAndAccept('9833333333');
  let last;
  for (let i = 0; i < 5; i += 1) {
    last = await api(`/api/v1/driver/trips/${lockedCtx.tripId}/verify-otp`, {
      method: 'POST',
      token: lockedCtx.drvToken,
      body: { otp: '111111' },
    });
  }
  assert.equal(last.status, 423);
  const locked = await api(`/api/v1/driver/trips/${lockedCtx.tripId}/verify-otp`, {
    method: 'POST',
    token: lockedCtx.drvToken,
    body: { otp: lockedCtx.otp },
  });
  assert.equal(locked.status, 423);
  await cancelTrip(lockedCtx);

  const usedCtx = await bookAndAccept('9844444444');
  const start = await api(`/api/v1/driver/trips/${usedCtx.tripId}/verify-otp`, {
    method: 'POST',
    token: usedCtx.drvToken,
    body: { otp: usedCtx.otp },
  });
  assert.equal(start.status, 200);
  assert.equal(start.data.trip.status, 'started');

  const reused = await api(`/api/v1/driver/trips/${usedCtx.tripId}/verify-otp`, {
    method: 'POST',
    token: usedCtx.drvToken,
    body: { otp: usedCtx.otp },
  });
  assert.equal(reused.status, 409);
});
