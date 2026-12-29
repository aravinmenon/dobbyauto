const express = require('express');
const { z } = require('zod');
const db = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const razorpayService = require('../services/razorpayService');

const router = express.Router();

// Create Razorpay order + QR using server-calculated fare
router.post('/razorpay/order', requireAuth, async (req, res, next) => {
  try {
    const parsed = z.object({ tripId: z.string().min(1) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'tripId is required' });

    const { rows } = await db.query('SELECT * FROM trips WHERE id = $1', [parsed.data.tripId]);
    const trip = rows[0];
    if (!trip) return res.status(404).json({ error: 'Trip not found' });
    if (req.user.role !== 'admin' && trip.customer_id !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    if (trip.payment_status === 'paid') {
      return res.json({ alreadyPaid: true, tripId: trip.id, paymentStatus: 'paid' });
    }

    const userRes = await db.query('SELECT id, name, phone, email FROM users WHERE id = $1', [trip.customer_id]);
    const payload = await razorpayService.createOrderAndQrForTrip(trip, userRes.rows[0] || {});
    return res.json(payload);
  } catch (err) {
    return next(err);
  }
});

// Verify Razorpay checkout signature
router.post('/razorpay/verify', requireAuth, async (req, res, next) => {
  try {
    const parsed = z
      .object({
        tripId: z.string().min(1),
        razorpay_order_id: z.string().min(1),
        razorpay_payment_id: z.string().min(1),
        razorpay_signature: z.string().min(1),
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Missing Razorpay verification fields' });

    const { tripId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = parsed.data;
    const { rows } = await db.query('SELECT * FROM trips WHERE id = $1', [tripId]);
    const trip = rows[0];
    if (!trip) return res.status(404).json({ error: 'Trip not found' });
    if (req.user.role !== 'admin' && trip.customer_id !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const payRes = await db.query('SELECT * FROM payments WHERE trip_id = $1', [trip.id]);
    const payRow = payRes.rows[0];
    if (payRow?.razorpay_order_id && payRow.razorpay_order_id !== razorpay_order_id) {
      return res.status(400).json({ error: 'Order ID does not match trip payment' });
    }

    const valid = razorpayService.verifyCheckoutSignature({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
    });
    if (!valid) {
      return res.status(400).json({ error: 'Invalid Razorpay payment signature' });
    }

    const result = await razorpayService.markPaymentPaid({
      tripId: trip.id,
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
    });
    return res.json({
      ok: true,
      paymentStatus: 'paid',
      duplicate: result.duplicate,
      paymentId: razorpay_payment_id,
    });
  } catch (err) {
    return next(err);
  }
});

// Razorpay webhook (verifies raw body HMAC-SHA256 signature)
router.post('/razorpay/webhook', async (req, res, next) => {
  try {
    const signature = req.headers['x-razorpay-signature'];
    const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
    if (!razorpayService.verifyWebhookSignature(rawBody, signature)) {
      return res.status(401).json({ error: 'Invalid webhook signature' });
    }

    const event = req.body || {};
    const eventType = event.event;
    const eventId = req.headers['x-razorpay-event-id'] || event.id || null;
    const paymentEntity = event.payload?.payment?.entity;
    const qrEntity = event.payload?.qr_code?.entity;

    if (eventType === 'payment.captured' || eventType === 'order.paid') {
      const orderId = paymentEntity?.order_id || event.payload?.order?.entity?.id || null;
      const tripId = paymentEntity?.notes?.tripId || event.payload?.order?.entity?.notes?.tripId || null;
      const paymentId = paymentEntity?.id || null;
      const result = await razorpayService.markPaymentPaid({ tripId, orderId, paymentId, eventId });
      return res.json({ ok: true, duplicate: result.duplicate, status: 'paid' });
    }

    if (eventType === 'qr_code.credited') {
      const qrId = qrEntity?.id || null;
      const paymentId = paymentEntity?.id || null;
      let tripId = qrEntity?.notes?.tripId || paymentEntity?.notes?.tripId || null;
      if (!tripId && qrId) {
        const byQr = await db.query('SELECT * FROM payments WHERE razorpay_qr_id = $1', [qrId]);
        tripId = byQr.rows[0]?.trip_id || null;
      }
      const result = await razorpayService.markPaymentPaid({ tripId, paymentId, eventId });
      return res.json({ ok: true, duplicate: result.duplicate, status: 'paid' });
    }

    if (eventType === 'payment.failed') {
      const orderId = paymentEntity?.order_id || null;
      const tripId = paymentEntity?.notes?.tripId || null;
      const paymentId = paymentEntity?.id || null;
      const reason = paymentEntity?.error_description || paymentEntity?.error_reason || 'Payment failed';
      const result = await razorpayService.markPaymentFailed({ tripId, orderId, paymentId, reason, eventId });
      return res.json({ ok: true, duplicate: result.duplicate, status: 'failed' });
    }

    return res.json({ ok: true, ignored: eventType || 'unknown' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
