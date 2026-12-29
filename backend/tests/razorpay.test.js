const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');

process.env.DEMO_MODE = 'true';
process.env.AUTH_MODE = 'dev';
process.env.NOTIFY_MODE = 'mock';
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret_key_for_razorpay_tests';

const app = require('../src/app');
const db = require('../src/config/db');

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

test('Razorpay order, QR, checkout signature verification, webhook verification, duplicate webhook, and failure handling', async () => {
  const { server, baseUrl } = await startServer();
  try {
    const cust = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9877777701', role: 'customer', language: 'en', otp: '1234' }),
    }).then((r) => r.json());

    const drv = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9111111111', role: 'driver', language: 'en', otp: '1234' }),
    }).then((r) => r.json());

    // Book a trip with online/upi
    const booked = await fetch(`${baseUrl}/api/v1/trips`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cust.token}` },
      body: JSON.stringify({
        pickupLat: 12.4231,
        pickupLng: 78.2169,
        pickupAddress: 'Kaveripattinam Bus Stand',
        dropLat: 12.4292,
        dropLng: 78.2175,
        dropAddress: 'Krishnagiri Road Junction',
        vehicleType: 'auto',
        tripType: 'local',
        paymentMethod: 'upi',
      }),
    }).then((r) => r.json());
    const tripId = booked.trip.id;

    // Driver accepts, starts, and completes with upi -> payment_status must remain 'pending'
    await fetch(`${baseUrl}/api/v1/driver/trips/${tripId}/accept`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${drv.token}` },
    });
    const active = await fetch(`${baseUrl}/api/v1/trips/active`, {
      headers: { Authorization: `Bearer ${cust.token}` },
    }).then((r) => r.json());
    await fetch(`${baseUrl}/api/v1/driver/trips/${tripId}/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${drv.token}` },
      body: JSON.stringify({ otp: active.trip.ride_otp }),
    });
    const comp = await fetch(`${baseUrl}/api/v1/driver/trips/${tripId}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${drv.token}` },
      body: JSON.stringify({ paymentMethod: 'upi' }),
    }).then((r) => r.json());
    assert.equal(comp.trip.payment_status, 'pending');

    // 1. Create order + QR using server-calculated fare (ignores any client amount)
    const ordRes = await fetch(`${baseUrl}/api/v1/payments/razorpay/order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cust.token}` },
      body: JSON.stringify({ tripId, amount: 1 }),
    });
    assert.equal(ordRes.status, 200);
    const ord = await ordRes.json();
    assert.equal(ord.amount, Number(comp.trip.final_fare));
    assert.ok(ord.order.id.startsWith('order_demo_'));
    assert.ok(ord.qr.image_url);

    // 2. Invalid checkout signature rejected
    const badVerify = await fetch(`${baseUrl}/api/v1/payments/razorpay/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cust.token}` },
      body: JSON.stringify({
        tripId,
        razorpay_order_id: ord.order.id,
        razorpay_payment_id: 'pay_test_1',
        razorpay_signature: 'bad_sig',
      }),
    });
    assert.equal(badVerify.status, 400);

    // 3. Valid checkout signature marks trip paid
    const goodSig = crypto
      .createHmac('sha256', 'demo_razorpay_secret')
      .update(`${ord.order.id}|pay_test_1`)
      .digest('hex');
    const okVerify = await fetch(`${baseUrl}/api/v1/payments/razorpay/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cust.token}` },
      body: JSON.stringify({
        tripId,
        razorpay_order_id: ord.order.id,
        razorpay_payment_id: 'pay_test_1',
        razorpay_signature: goodSig,
      }),
    });
    assert.equal(okVerify.status, 200);
    const paidTrip = (await db.query('SELECT * FROM trips WHERE id = $1', [tripId])).rows[0];
    assert.equal(paidTrip.payment_status, 'paid');

    // 4. Webhook: invalid signature rejected, valid webhook idempotent, payment.failed on another trip
    const badHook = await fetch(`${baseUrl}/api/v1/payments/razorpay/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': 'invalid' },
      body: JSON.stringify({ event: 'payment.captured' }),
    });
    assert.equal(badHook.status, 401);

    const dupBody = JSON.stringify({
      event: 'payment.captured',
      payload: { payment: { entity: { id: 'pay_test_1', order_id: ord.order.id, notes: { tripId } } } },
    });
    const dupSig = crypto.createHmac('sha256', 'demo_webhook_secret').update(dupBody).digest('hex');
    const dupHook = await fetch(`${baseUrl}/api/v1/payments/razorpay/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': dupSig, 'x-razorpay-event-id': 'evt_1' },
      body: dupBody,
    });
    assert.equal(dupHook.status, 200);
    const dupData = await dupHook.json();
    assert.equal(dupData.duplicate, true);

    // Test payment.failed webhook on a fresh trip
    const cust2 = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9877777702', role: 'customer', language: 'en', otp: '1234' }),
    }).then((r) => r.json());
    const b2 = await fetch(`${baseUrl}/api/v1/trips`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cust2.token}` },
      body: JSON.stringify({
        pickupLat: 12.4231,
        pickupLng: 78.2169,
        pickupAddress: 'Kaveripattinam Bus Stand',
        dropLat: 12.4292,
        dropLng: 78.2175,
        dropAddress: 'Krishnagiri Road Junction',
        vehicleType: 'auto',
        tripType: 'local',
        paymentMethod: 'online',
      }),
    }).then((r) => r.json());
    const failBody = JSON.stringify({
      event: 'payment.failed',
      payload: { payment: { entity: { id: 'pay_fail_1', error_description: 'Bank declined', notes: { tripId: b2.trip.id } } } },
    });
    const failSig = crypto.createHmac('sha256', 'demo_webhook_secret').update(failBody).digest('hex');
    const failHook = await fetch(`${baseUrl}/api/v1/payments/razorpay/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': failSig, 'x-razorpay-event-id': 'evt_fail_1' },
      body: failBody,
    });
    assert.equal(failHook.status, 200);
    const failedTrip = (await db.query('SELECT * FROM trips WHERE id = $1', [b2.trip.id])).rows[0];
    assert.equal(failedTrip.payment_status, 'failed');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
