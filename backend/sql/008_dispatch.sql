-- Auto-dispatch persistence across server restarts

ALTER TABLE trips ADD COLUMN IF NOT EXISTS dispatch_round INTEGER NOT NULL DEFAULT 0;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS dispatch_next_at TIMESTAMPTZ;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS dispatch_notified JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_trips_dispatch_pending
  ON trips (status, dispatch_next_at)
  WHERE status = 'requested' AND driver_id IS NULL;
