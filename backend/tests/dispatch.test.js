const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.DEMO_MODE = 'true';
process.env.AUTH_MODE = 'dev';
process.env.NOTIFY_MODE = 'mock';
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret_key_for_dispatch_tests';
process.env.DISPATCH_RADII_KM = '5,10,15';
process.env.DISPATCH_ROUND_SECONDS = '1';

const app = require('../src/app');
const redisSvc = require('../src/config/redis');
const db = require('../src/config/db');
const { advanceDueDispatches } = require('../src/services/dispatchService');

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

test('Auto-dispatch expands 5->10->15 km, handles retry, atomic accept, and cancel during dispatch', async () => {
  const { server, baseUrl } = await startServer();
  try {
    const custLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9876543210', role: 'customer', language: 'en', otp: '1234' }),
    }).then((r) => r.json());

    const drv1Login = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9111111111', role: 'driver', language: 'en', otp: '1234' }),
    }).then((r) => r.json());

    const drv2Login = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9222222222', role: 'driver', language: 'en', otp: '1234' }),
    }).then((r) => r.json());

    // Place driver 1 at ~8 km away (inside 10 km, outside 5 km)
    await redisSvc.setDriverLocation('33333333-3333-4333-8333-333333333331', 12.495, 78.2169, 'auto');
    // Place driver 2 at ~13 km away (inside 15 km, outside 10 km)
    await redisSvc.setDriverLocation('33333333-3333-4333-8333-333333333332', 12.54, 78.2169, 'auto');

    // 1. Book trip at Kaveripattinam Bus Stand (12.4231, 78.2169) -> round 0 (5 km) finds 0 drivers
    const bookRes = await fetch(`${baseUrl}/api/v1/trips`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custLogin.token}` },
      body: JSON.stringify({
        pickupLat: 12.4231,
        pickupLng: 78.2169,
        pickupAddress: 'Kaveripattinam Bus Stand',
        dropLat: 12.4292,
        dropLng: 78.2175,
        dropAddress: 'Krishnagiri Road Junction',
        vehicleType: 'auto',
        tripType: 'local',
        paymentMethod: 'cash',
      }),
    });
    assert.equal(bookRes.status, 201);
    const booked = await bookRes.json();
    assert.equal(booked.nearbyDriversNotified, 0);
    const tripId = booked.trip.id;

    // Force due timestamp and advance to round 1 (10 km -> notifies driver 1)
    await db.query(
      'UPDATE trips SET dispatch_round = $1, dispatch_next_at = $2, dispatch_notified = $3 WHERE id = $4',
      [0, new Date(Date.now() - 1000).toISOString(), JSON.stringify([]), tripId]
    );
    await advanceDueDispatches();
    let row = (await db.query('SELECT * FROM trips WHERE id = $1', [tripId])).rows[0];
    assert.equal(row.dispatch_round, 1);
    assert.ok(row.dispatch_notified.includes('33333333-3333-4333-8333-333333333331'));

    // Advance to round 2 (15 km -> notifies driver 2)
    await db.query(
      'UPDATE trips SET dispatch_round = $1, dispatch_next_at = $2, dispatch_notified = $3 WHERE id = $4',
      [1, new Date(Date.now() - 1000).toISOString(), JSON.stringify(row.dispatch_notified), tripId]
    );
    await advanceDueDispatches();
    row = (await db.query('SELECT * FROM trips WHERE id = $1', [tripId])).rows[0];
    assert.equal(row.dispatch_round, 2);
    assert.ok(row.dispatch_notified.includes('33333333-3333-4333-8333-333333333332'));

    // Advance past final round -> closes dispatch
    await db.query(
      'UPDATE trips SET dispatch_round = $1, dispatch_next_at = $2, dispatch_notified = $3 WHERE id = $4',
      [2, new Date(Date.now() - 1000).toISOString(), JSON.stringify(row.dispatch_notified), tripId]
    );
    await advanceDueDispatches();
    row = (await db.query('SELECT * FROM trips WHERE id = $1', [tripId])).rows[0];
    assert.equal(row.dispatch_next_at, null);

    // Retry dispatch
    const retryRes = await fetch(`${baseUrl}/api/v1/trips/${tripId}/retry-dispatch`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${custLogin.token}` },
    });
    assert.equal(retryRes.status, 200);

    // 2. Simultaneous accepts -> only 1 succeeds (200), other gets 409
    const [acc1, acc2] = await Promise.all([
      fetch(`${baseUrl}/api/v1/driver/trips/${tripId}/accept`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${drv1Login.token}` },
      }),
      fetch(`${baseUrl}/api/v1/driver/trips/${tripId}/accept`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${drv2Login.token}` },
      }),
    ]);
    const statuses = [acc1.status, acc2.status].sort();
    assert.deepEqual(statuses, [200, 409]);

    // 3. Cancel during dispatch clears dispatch_next_at (use a second customer)
    const cust2Login = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9855555555', role: 'customer', language: 'en', otp: '1234' }),
    }).then((r) => r.json());
    const book2 = await fetch(`${baseUrl}/api/v1/trips`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cust2Login.token}` },
      body: JSON.stringify({
        pickupLat: 12.4231,
        pickupLng: 78.2169,
        pickupAddress: 'Kaveripattinam Bus Stand',
        dropLat: 12.4292,
        dropLng: 78.2175,
        dropAddress: 'Krishnagiri Road Junction',
        vehicleType: 'auto',
        tripType: 'local',
        paymentMethod: 'cash',
      }),
    }).then((r) => r.json());
    assert.ok(book2.trip?.id);
    const cancelRes = await fetch(`${baseUrl}/api/v1/trips/${book2.trip.id}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cust2Login.token}` },
      body: JSON.stringify({ reason: 'Changed mind' }),
    });
    assert.equal(cancelRes.status, 200);
    const cancelledRow = (await db.query('SELECT * FROM trips WHERE id = $1', [book2.trip.id])).rows[0];
    assert.equal(cancelledRow.status, 'cancelled');
    assert.equal(cancelledRow.dispatch_next_at, null);
  } finally {
    await redisSvc.setDriverLocation('33333333-3333-4333-8333-333333333331', 12.4231, 78.2169, 'auto');
    await redisSvc.setDriverLocation('33333333-3333-4333-8333-333333333332', 12.4258, 78.2194, 'auto');
    await redisSvc.setDriverActiveTrip('33333333-3333-4333-8333-333333333331', null);
    await redisSvc.setDriverActiveTrip('33333333-3333-4333-8333-333333333332', null);
    await new Promise((resolve) => server.close(resolve));
  }
});
