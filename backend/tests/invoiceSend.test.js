const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.NODE_ENV = 'test';
process.env.DEMO_MODE = 'true';
process.env.AUTH_MODE = 'dev';
process.env.JWT_SECRET = 'test_secret_key_for_unit_tests_only_12345';
process.env.NOTIFY_MODE = 'mock';

const app = require('../src/app');
const { resetDemoState } = require('../src/config/demoStore');
const { getOutbox, clearOutbox } = require('../src/services/emailService');
const { invoiceText } = require('../src/services/invoiceService');

async function api(baseUrl, path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: res.status, data: await res.json() };
}

test('invoice text includes fare and addresses', () => {
  const text = invoiceText({
    invoiceNumber: 'INV-TEST01',
    status: 'completed',
    pickupAddress: 'Bus Stand',
    dropAddress: 'Market',
    vehicleType: 'auto',
    tripType: 'local',
    distanceKm: 1.2,
    subtotal: 40,
    discount: 0,
    tipAmount: 0,
    total: 40,
    paymentMethod: 'cash',
  });
  assert.match(text, /INV-TEST01/);
  assert.match(text, /Bus Stand/);
  assert.match(text, /Rs.40/);
});

test('customer can email the trip invoice and free OTP can use email', async () => {
  resetDemoState();
  clearOutbox();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const otpRes = await api(baseUrl, '/api/v1/auth/send-otp', {
      method: 'POST',
      body: { phone: '9876543210', email: 'aravindhan@example.com' },
    });
    assert.equal(otpRes.status, 200);
    assert.equal(otpRes.data.emailSent, true);
    assert.equal(getOutbox()[0].to, 'aravindhan@example.com');
    assert.match(getOutbox()[0].subject, /OTP/);

    const login = await api(baseUrl, '/api/v1/auth/login', {
      method: 'POST',
      body: { phone: '9876543210', role: 'customer', otp: otpRes.data.demoOtp },
    });
    assert.equal(login.status, 200);

    const book = await api(baseUrl, '/api/v1/trips', {
      method: 'POST',
      token: login.data.token,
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

    const sent = await api(baseUrl, `/api/v1/trips/${book.data.trip.id}/invoice/send`, {
      method: 'POST',
      token: login.data.token,
      body: { channels: ['email', 'whatsapp'] },
    });
    assert.equal(sent.status, 200);
    assert.equal(sent.data.send.email.ok, true);
    assert.match(sent.data.send.share.whatsappLink, /^https:\/\/wa\.me\/91/);
    assert.match(getOutbox()[0].subject, /invoice/i);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
