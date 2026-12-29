-- Phase 1: Razorpay order, QR, and webhook verification

ALTER TABLE payments ADD COLUMN IF NOT EXISTS razorpay_order_id VARCHAR(100);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS razorpay_payment_id VARCHAR(100);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS razorpay_signature VARCHAR(200);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS razorpay_qr_id VARCHAR(100);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS qr_image_url TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS webhook_event_id VARCHAR(100);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS failure_reason TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_razorpay_payment_id
  ON payments (razorpay_payment_id)
  WHERE razorpay_payment_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_webhook_event_id
  ON payments (webhook_event_id)
  WHERE webhook_event_id IS NOT NULL;
