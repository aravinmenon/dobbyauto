const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.DEMO_MODE = 'true';
process.env.AUTH_MODE = 'dev';
process.env.NOTIFY_MODE = 'mock';
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret_key_for_new_features_tests';

const app = require('../src/app');

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

test('Multi-stop rides, trip chat, public tracking /track/:id, UPI QR, and driver demand bonus', async () => {
  const { server, baseUrl } = await startServer();
  try {
    const custLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9876543210', role: 'customer', language: 'en', otp: '1234' }),
    }).then((r) => r.json());
    assert.ok(custLogin.token);

    const drvLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9111111111', role: 'driver', language: 'en', otp: '1234' }),
    }).then((r) => r.json());
    assert.ok(drvLogin.token);

    // 1. Multi-stop estimate
    const est = await fetch(`${baseUrl}/api/v1/trips/estimate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custLogin.token}` },
      body: JSON.stringify({
        pickupLat: 12.4231,
        pickupLng: 78.2169,
        dropLat: 12.5186,
        dropLng: 78.2137,
        stops: [{ lat: 12.4258, lng: 78.2194, address: 'Daily Market' }],
        vehicleType: 'auto',
        tripType: 'local',
      }),
    }).then((r) => r.json());
    assert.ok(est.distanceKm > 5);
    assert.ok(est.estimatedFare >= 40);

    // 2. Book multi-stop trip
    const bookedRes = await fetch(`${baseUrl}/api/v1/trips`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custLogin.token}` },
      body: JSON.stringify({
        pickupLat: 12.4231,
        pickupLng: 78.2169,
        pickupAddress: 'Kaveripattinam Bus Stand',
        dropLat: 12.5186,
        dropLng: 78.2137,
        dropAddress: 'Krishnagiri New Bus Stand',
        stops: [{ lat: 12.4258, lng: 78.2194, address: 'Daily Market' }],
        vehicleType: 'auto',
        tripType: 'local',
        paymentMethod: 'upi',
      }),
    });
    assert.equal(bookedRes.status, 201);
    const booked = await bookedRes.json();
    const tripId = booked.trip.id;

    // 3. Driver accepts
    const accRes = await fetch(`${baseUrl}/api/v1/driver/trips/${tripId}/accept`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${drvLogin.token}` },
    });
    assert.equal(accRes.status, 200);

    // 4. Chat between customer and driver
    const m1 = await fetch(`${baseUrl}/api/v1/trips/${tripId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custLogin.token}` },
      body: JSON.stringify({ text: "I'm at pickup" }),
    });
    assert.equal(m1.status, 201);
    const m2 = await fetch(`${baseUrl}/api/v1/trips/${tripId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${drvLogin.token}` },
      body: JSON.stringify({ text: 'On my way' }),
    });
    assert.equal(m2.status, 201);
    const msgs = await fetch(`${baseUrl}/api/v1/trips/${tripId}/messages`, {
      headers: { Authorization: `Bearer ${custLogin.token}` },
    }).then((r) => r.json());
    assert.equal(msgs.messages.length, 2);

    // 5. Public tracking API + /track/:id HTML + UPI URL
    const pub = await fetch(`${baseUrl}/api/v1/trips/public/${tripId}`).then((r) => r.json());
    assert.equal(pub.trip.id, tripId);
    assert.ok(pub.trip.upiPayUrl.startsWith('upi://pay?'));
    const htmlRes = await fetch(`${baseUrl}/track/${tripId}`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.ok(html.includes('TN RIDE Live Tracking'));

    // 6. Driver demand hotspots & daily bonus target
    const demand = await fetch(`${baseUrl}/api/v1/driver/demand`, {
      headers: { Authorization: `Bearer ${drvLogin.token}` },
    }).then((r) => r.json());
    assert.ok(demand.hotspots.length >= 3);
    assert.equal(demand.dailyTarget.targetTrips, 5);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
