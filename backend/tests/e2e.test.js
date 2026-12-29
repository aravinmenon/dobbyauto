const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.NODE_ENV = 'test';
process.env.DEMO_MODE = 'true';
process.env.AUTH_MODE = 'dev';
process.env.JWT_SECRET = 'test_secret_key_for_unit_tests_only_12345';
process.env.FREE_SMS = 'false';
process.env.FREE_WHATSAPP_GATEWAY = 'false';
process.env.TEXTBELT_API_KEY = '';

const app = require('../src/app');
const { initSocket } = require('../src/services/socketService');
const { resetDemoState } = require('../src/config/demoStore');

let server;
let baseUrl;

test.before(async () => {
  resetDemoState();
  server = http.createServer(app);
  initSocket(server);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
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

test('End-to-end ride lifecycle: book -> accept -> arrived -> OTP start -> complete -> rate -> admin report', async () => {
  // 1. Health & Landmarks
  const health = await api('/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.demoMode, true);
  assert.equal(health.data.notify.liveSms, false);

  const landmarks = await api('/api/v1/landmarks');
  assert.equal(landmarks.status, 200);
  assert.ok(landmarks.data.landmarks.length >= 5);

  // 2. Customer login
  const custLogin = await api('/api/v1/auth/login', {
    method: 'POST',
    body: { phone: '9876543210', name: 'Aravindhan', role: 'customer', language: 'ta', otp: '123456' },
  });
  assert.equal(custLogin.status, 200);
  const custToken = custLogin.data.token;

  // 3. Driver login (seeded approved driver Senthil)
  const drvLogin = await api('/api/v1/auth/login', {
    method: 'POST',
    body: { phone: '9111111111', name: 'Senthil Kumar', role: 'driver', language: 'ta', otp: '123456' },
  });
  assert.equal(drvLogin.status, 200);
  const drvToken = drvLogin.data.token;

  // 4. Admin login
  const adminLogin = await api('/api/v1/auth/admin-login', {
    method: 'POST',
    body: { phone: '9000000001', password: 'admin1234' },
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.data.token;

  // 5. Fare estimate
  const est = await api('/api/v1/trips/estimate', {
    method: 'POST',
    token: custToken,
    body: {
      pickupLat: 12.4231,
      pickupLng: 78.2169,
      dropLat: 12.4292,
      dropLng: 78.2175,
      vehicleType: 'auto',
      tripType: 'local',
    },
  });
  assert.equal(est.status, 200);
  assert.ok(est.data.estimatedFare >= 40);

  // 6. Book auto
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
      paymentMethod: 'upi',
    },
  });
  assert.equal(book.status, 201);
  const trip = book.data.trip;
  assert.equal(trip.status, 'requested');
  assert.equal(trip.ride_otp, undefined);
  assert.ok(book.data.nearbyDriversNotified >= 1);
  assert.ok(Array.isArray(book.data.driverAlerts));
  assert.ok(book.data.driverAlerts.length >= 1);
  assert.equal(book.data.driverAlerts[0].smsOk, true);
  assert.equal(book.data.driverAlerts[0].whatsappOk, true);
  assert.equal(book.data.customerAlert.smsOk, true);

  // 7. Driver accepts
  const accept = await api(`/api/v1/driver/trips/${trip.id}/accept`, {
    method: 'POST',
    token: drvToken,
  });
  assert.equal(accept.status, 200);
  assert.equal(accept.data.trip.status, 'accepted');
  assert.equal(accept.data.customerAlert.details.smsOk, true);
  assert.equal(accept.data.customerAlert.otp.smsOk, true);
  assert.equal(accept.data.driverAlert.whatsappOk, true);
  assert.equal(accept.data.trip.driver_name, 'Senthil Kumar');
  assert.equal(accept.data.trip.ride_otp, undefined);

  const customerActive = await api('/api/v1/trips/active', { token: custToken });
  assert.equal(customerActive.status, 200);
  assert.equal(String(customerActive.data.trip.ride_otp).length, 6);

  const track = await api(`/api/v1/trips/${trip.id}/track`, { token: custToken });
  assert.equal(track.status, 200);
  assert.ok(track.data.driverLocation);
  assert.ok(track.data.distanceKm >= 0);

  const openRides = await api('/api/v1/driver/trips/open', { token: drvToken });
  assert.equal(openRides.status, 200);

  // 8. Driver arrived
  const arrived = await api(`/api/v1/driver/trips/${trip.id}/arrived`, {
    method: 'POST',
    token: drvToken,
  });
  assert.equal(arrived.status, 200);
  assert.equal(arrived.data.trip.status, 'arrived');

  // 9. Wrong OTP rejected, right OTP starts ride
  const badOtp = await api(`/api/v1/driver/trips/${trip.id}/start`, {
    method: 'POST',
    token: drvToken,
    body: { otp: '000000' },
  });
  assert.equal(badOtp.status, 401);

  const start = await api(`/api/v1/driver/trips/${trip.id}/start`, {
    method: 'POST',
    token: drvToken,
    body: { otp: customerActive.data.trip.ride_otp },
  });
  assert.equal(start.status, 200);
  assert.equal(start.data.trip.status, 'started');

  // 10. Complete ride & collect CASH (online/UPI requires server-verified Razorpay payment)
  const complete = await api(`/api/v1/driver/trips/${trip.id}/complete`, {
    method: 'POST',
    token: drvToken,
    body: { paymentMethod: 'cash' },
  });
  assert.equal(complete.status, 200);
  assert.equal(complete.data.trip.status, 'completed');
  assert.equal(complete.data.trip.payment_status, 'paid');

  // 11. Customer rates driver
  const rate = await api(`/api/v1/trips/${trip.id}/rate`, {
    method: 'POST',
    token: custToken,
    body: { stars: 5, comment: 'Quick and polite auto ride!' },
  });
  assert.equal(rate.status, 201);

  // 12. Admin summary reflects completed trip
  const summary = await api('/api/v1/admin/reports/summary', { token: adminToken });
  assert.equal(summary.status, 200);
  assert.equal(summary.data.summary.total_completed_trips, 2);
  assert.ok(Number(summary.data.summary.total_gmv) >= 40);
});

test('Send 4-digit OTP to 9876543210 and verify login', async () => {
  const sendRes = await api('/api/v1/auth/send-otp', {
    method: 'POST',
    body: { phone: '9876543210' },
  });
  assert.equal(sendRes.status, 200);
  assert.equal(sendRes.data.ok, true);
  assert.equal(sendRes.data.demoOtp.length, 4);
  assert.equal(sendRes.data.notify.smsOk, true);
  assert.equal(sendRes.data.notify.whatsappOk, true);
  assert.match(sendRes.data.demoWhatsAppText, /OTP/);

  const loginRes = await api('/api/v1/auth/login', {
    method: 'POST',
    body: { phone: '9876543210', name: 'Demo Rider', role: 'customer', otp: sendRes.data.demoOtp },
  });
  assert.equal(loginRes.status, 200);
  assert.equal(loginRes.data.user.phone, '9876543210');
  assert.ok(loginRes.data.token);
});
