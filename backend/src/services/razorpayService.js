const crypto = require('crypto');
const db = require('../config/db');
const env = require('../config/env');
const catalogService = require('./catalogService');
const { getIO } = require('./socketService');

function isLiveConfigured() {
  return Boolean(env.razorpayKeyId && env.razorpayKeySecret);
}

function authHeader() {
  return 'Basic ' + Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString('base64');
}

function timingSafeHexEqual(a, b) {
  const s1 = String(a || '');
  const s2 = String(b || '');
  if (!s1 || s1.length !== s2.length) return false;
  return crypto.timingSafeEqual(Buffer.from(s1, 'utf8'), Buffer.from(s2, 'utf8'));
}

function verifyCheckoutSignature({ orderId, paymentId, signature }) {
  const secret = env.razorpayKeySecret || (env.demoMode ? 'demo_razorpay_secret' : '');
  if (!secret || !orderId || !paymentId || !signature) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return timingSafeHexEqual(expected, signature);
}

function verifyWebhookSignature(rawBody, signature) {
  const secret = env.razorpayWebhookSecret || (env.demoMode ? 'demo_webhook_secret' : '');
  if (!secret || !rawBody || !signature) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('hex');
  return timingSafeHexEqual(expected, signature);
}

async function razorpayApi(path, body) {
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    method: 'POST',
    headers: {
      Authorization: authHeader(),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.description || `Razorpay API error ${res.status}`);
  }
  return data;
}

async function createOrderAndQrForTrip(trip, customer = {}) {
  const amountInr = Number(trip.final_fare || trip.estimated_fare || 0);
  if (!Number.isFinite(amountInr) || amountInr <= 0) {
    throw new Error('Invalid trip fare amount');
  }
  const amountPaise = Math.round(amountInr * 100);

  let order;
  let qr = null;

  if (isLiveConfigured()) {
    order = await razorpayApi('/orders', {
      amount: amountPaise,
      currency: 'INR',
      receipt: `tnride_${String(trip.id).slice(0, 24)}`,
      notes: { tripId: trip.id, customerId: trip.customer_id },
    });
    try {
      qr = await razorpayApi('/payments/qr_codes', {
        type: 'upi_qr',
        name: 'TN Ride Fare',
        usage: 'single_use',
        fixed_amount: true,
        payment_amount: amountPaise,
        description: `Trip ${String(trip.id).slice(0, 8)}`,
        notes: { tripId: trip.id },
      });
    } catch {
      qr = null;
    }
  } else if (env.demoMode) {
    order = {
      id: `order_demo_${String(trip.id).replace(/-/g, '').slice(0, 14)}`,
      amount: amountPaise,
      currency: 'INR',
      status: 'created',
    };
    qr = {
      id: `qr_demo_${String(trip.id).replace(/-/g, '').slice(0, 14)}`,
      image_url: `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(`razorpay://qr/${order.id}?am=${amountInr.toFixed(2)}`)}`,
    };
  } else {
    throw new Error('Razorpay keys not configured');
  }

  const existing = await db.query('SELECT * FROM payments WHERE trip_id = $1', [trip.id]);
  if (existing.rows[0]) {
    await db.query(
      'UPDATE payments SET razorpay_order_id = $1, razorpay_qr_id = $2, qr_image_url = $3, amount = $4, status = $5, updated_at = NOW() WHERE trip_id = $6',
      [order.id, qr?.id || null, qr?.image_url || null, amountInr, existing.rows[0].status === 'paid' ? 'paid' : 'pending', trip.id]
    );
  } else {
    const rec = await catalogService.recordPayment({
      tripId: trip.id,
      customerId: trip.customer_id,
      amount: amountInr,
      method: 'online',
      status: 'pending',
      providerRef: order.id,
    });
    await db.query(
      'UPDATE payments SET razorpay_order_id = $1, razorpay_qr_id = $2, qr_image_url = $3, amount = $4, status = $5, updated_at = NOW() WHERE trip_id = $6',
      [order.id, qr?.id || null, qr?.image_url || null, amountInr, rec.status, trip.id]
    );
  }

  return {
    keyId: env.razorpayKeyId || 'rzp_test_demo',
    demoMode: !isLiveConfigured(),
    amount: amountInr,
    amountPaise,
    currency: 'INR',
    order,
    qr,
    prefill: {
      name: customer.name || 'TN Ride Customer',
      contact: customer.phone || '',
      email: customer.email || '',
    },
  };
}

async function markPaymentPaid({ tripId, orderId, paymentId, signature = null, eventId = null }) {
  if (eventId) {
    const dupEvent = await db.query('SELECT * FROM payments WHERE webhook_event_id = $1', [eventId]);
    if (dupEvent.rows[0]) {
      return { duplicate: true, payment: dupEvent.rows[0] };
    }
  }
  if (paymentId) {
    const dupPay = await db.query('SELECT * FROM payments WHERE razorpay_payment_id = $1', [paymentId]);
    if (dupPay.rows[0] && dupPay.rows[0].status === 'paid') {
      return { duplicate: true, payment: dupPay.rows[0] };
    }
  }

  let resolvedTripId = tripId;
  if (!resolvedTripId && orderId) {
    const byOrder = await db.query('SELECT * FROM payments WHERE razorpay_order_id = $1', [orderId]);
    resolvedTripId = byOrder.rows[0]?.trip_id || null;
  }
  if (!resolvedTripId) return { duplicate: false, payment: null };

  const updatedPay = await db.query(
    'UPDATE payments SET status = $1, razorpay_payment_id = COALESCE($2, razorpay_payment_id), razorpay_signature = COALESCE($3, razorpay_signature), webhook_event_id = COALESCE($4, webhook_event_id), failure_reason = $5, updated_at = NOW() WHERE trip_id = $6',
    ['paid', paymentId || null, signature || null, eventId || null, null, resolvedTripId]
  );
  await db.query('UPDATE trips SET payment_status = $1 WHERE id = $2', ['paid', resolvedTripId]);

  const tripRes = await db.query('SELECT * FROM trips WHERE id = $1', [resolvedTripId]);
  const trip = tripRes.rows[0];
  if (trip) {
    getIO()?.to(`trip:${trip.id}`).to(`user:${trip.customer_id}`).emit('trip:payment_updated', {
      tripId: trip.id,
      paymentStatus: 'paid',
      paymentId: paymentId || null,
    });
  }
  return { duplicate: false, payment: updatedPay.rows[0] || null, trip };
}

async function markPaymentFailed({ tripId, orderId, paymentId, reason, eventId = null }) {
  if (eventId) {
    const dupEvent = await db.query('SELECT * FROM payments WHERE webhook_event_id = $1', [eventId]);
    if (dupEvent.rows[0]) {
      return { duplicate: true, payment: dupEvent.rows[0] };
    }
  }

  let resolvedTripId = tripId;
  if (!resolvedTripId && orderId) {
    const byOrder = await db.query('SELECT * FROM payments WHERE razorpay_order_id = $1', [orderId]);
    resolvedTripId = byOrder.rows[0]?.trip_id || null;
  }
  if (!resolvedTripId) return { duplicate: false, payment: null };

  const existing = await db.query('SELECT * FROM payments WHERE trip_id = $1', [resolvedTripId]);
  if (existing.rows[0]?.status === 'paid') {
    return { duplicate: true, payment: existing.rows[0] };
  }

  const updatedPay = await db.query(
    'UPDATE payments SET status = $1, razorpay_payment_id = COALESCE($2, razorpay_payment_id), razorpay_signature = COALESCE($3, razorpay_signature), webhook_event_id = COALESCE($4, webhook_event_id), failure_reason = $5, updated_at = NOW() WHERE trip_id = $6',
    ['failed', paymentId || null, null, eventId || null, reason || 'Payment failed', resolvedTripId]
  );
  await db.query('UPDATE trips SET payment_status = $1 WHERE id = $2', ['failed', resolvedTripId]);

  const tripRes = await db.query('SELECT * FROM trips WHERE id = $1', [resolvedTripId]);
  const trip = tripRes.rows[0];
  if (trip) {
    getIO()?.to(`trip:${trip.id}`).to(`user:${trip.customer_id}`).emit('trip:payment_updated', {
      tripId: trip.id,
      paymentStatus: 'failed',
      reason: reason || 'Payment failed',
    });
  }
  return { duplicate: false, payment: updatedPay.rows[0] || null };
}

module.exports = {
  isLiveConfigured,
  createOrderAndQrForTrip,
  verifyCheckoutSignature,
  verifyWebhookSignature,
  markPaymentPaid,
  markPaymentFailed,
};
