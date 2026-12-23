-- dobbyauto PostgreSQL Schema (v1 - Kaveripattinam Auto Launch)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL DEFAULT 'User',
  phone VARCHAR(20) UNIQUE NOT NULL,
  email VARCHAR(150),
  password_hash TEXT,
  role VARCHAR(20) NOT NULL CHECK (role IN ('customer', 'driver', 'admin')),
  language VARCHAR(5) NOT NULL DEFAULT 'ta' CHECK (language IN ('en', 'ta')),
  emergency_contact VARCHAR(20),
  fcm_token TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  profile_completed BOOLEAN NOT NULL DEFAULT FALSE,
  home_address TEXT,
  home_lat DOUBLE PRECISION,
  home_lng DOUBLE PRECISION,
  work_address TEXT,
  work_lat DOUBLE PRECISION,
  work_lng DOUBLE PRECISION,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS drivers (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  vehicle_type VARCHAR(20) NOT NULL DEFAULT 'auto' CHECK (vehicle_type IN ('auto', 'mini', 'sedan', 'suv')),
  vehicle_number VARCHAR(30) NOT NULL,
  license_number VARCHAR(40) NOT NULL,
  approval_status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected', 'suspended')),
  is_online BOOLEAN NOT NULL DEFAULT FALSE,
  upi_id VARCHAR(100),
  commission_balance NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  rating_avg NUMERIC(3, 2) NOT NULL DEFAULT 5.00,
  total_trips INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS driver_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id UUID NOT NULL REFERENCES drivers(user_id) ON DELETE CASCADE,
  doc_type VARCHAR(20) NOT NULL CHECK (doc_type IN ('dl', 'rc', 'insurance', 'permit', 'photo')),
  file_path TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  rejection_reason TEXT,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS fare_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  city VARCHAR(80) NOT NULL DEFAULT 'Kaveripattinam',
  vehicle_type VARCHAR(20) NOT NULL CHECK (vehicle_type IN ('auto', 'mini', 'sedan', 'suv')),
  trip_type VARCHAR(20) NOT NULL DEFAULT 'local' CHECK (trip_type IN ('local', 'outstation', 'airport', 'rental')),
  base_fare NUMERIC(10, 2) NOT NULL,
  base_km NUMERIC(6, 2) NOT NULL,
  per_km_rate NUMERIC(10, 2) NOT NULL,
  per_min_rate NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  night_multiplier NUMERIC(4, 2) NOT NULL DEFAULT 1.25,
  commission_percent NUMERIC(5, 2) NOT NULL DEFAULT 10.00,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (city, vehicle_type, trip_type)
);

CREATE TABLE IF NOT EXISTS trips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES users(id),
  driver_id UUID REFERENCES drivers(user_id),
  vehicle_type VARCHAR(20) NOT NULL DEFAULT 'auto',
  trip_type VARCHAR(20) NOT NULL DEFAULT 'local',
  pickup_lat DOUBLE PRECISION NOT NULL,
  pickup_lng DOUBLE PRECISION NOT NULL,
  pickup_address TEXT NOT NULL,
  drop_lat DOUBLE PRECISION NOT NULL,
  drop_lng DOUBLE PRECISION NOT NULL,
  drop_address TEXT NOT NULL,
  estimated_km NUMERIC(8, 2) NOT NULL,
  estimated_fare NUMERIC(10, 2) NOT NULL,
  final_fare NUMERIC(10, 2),
  commission_amount NUMERIC(10, 2) DEFAULT 0.00,
  ride_otp VARCHAR(6),
  ride_otp_hash TEXT,
  ride_otp_expires_at TIMESTAMPTZ,
  ride_otp_attempts INTEGER NOT NULL DEFAULT 0,
  ride_otp_locked BOOLEAN NOT NULL DEFAULT FALSE,
  ride_otp_used BOOLEAN NOT NULL DEFAULT FALSE,
  ride_otp_resend_count INTEGER NOT NULL DEFAULT 0,
  ride_otp_last_sent_at TIMESTAMPTZ,
  payment_method VARCHAR(20) NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash', 'upi')),
  payment_status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid')),
  pickup_note TEXT,
  rider_name VARCHAR(100),
  rider_phone VARCHAR(20),
  passenger_count INTEGER NOT NULL DEFAULT 1,
  goods_details TEXT,
  scheduled_at TIMESTAMPTZ,
  status VARCHAR(20) NOT NULL DEFAULT 'requested' CHECK (
    status IN ('requested', 'accepted', 'arrived', 'started', 'completed', 'cancelled')
  ),
  cancelled_by VARCHAR(20),
  cancel_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS ratings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID UNIQUE NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  from_user_id UUID NOT NULL REFERENCES users(id),
  to_user_id UUID NOT NULL REFERENCES users(id),
  stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS complaints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID REFERENCES trips(id) ON DELETE SET NULL,
  raised_by_user_id UUID NOT NULL REFERENCES users(id),
  category VARCHAR(50) NOT NULL,
  description TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved')),
  admin_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sos_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID REFERENCES trips(id) ON DELETE SET NULL,
  user_id UUID NOT NULL REFERENCES users(id),
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS commission_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id UUID NOT NULL REFERENCES drivers(user_id) ON DELETE CASCADE,
  trip_id UUID REFERENCES trips(id) ON DELETE SET NULL,
  amount NUMERIC(10, 2) NOT NULL,
  type VARCHAR(20) NOT NULL CHECK (type IN ('trip_fee', 'settlement', 'adjustment')),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for fast lookups
CREATE INDEX IF NOT EXISTS idx_trips_customer ON trips(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_trips_driver ON trips(driver_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_trips_status ON trips(status);
CREATE INDEX IF NOT EXISTS idx_sos_status ON sos_alerts(status);

-- Seed Kaveripattinam Auto Fare (adjust per Krishnagiri RTO official rates)
INSERT INTO fare_configs (city, vehicle_type, trip_type, base_fare, base_km, per_km_rate, per_min_rate, night_multiplier, commission_percent)
VALUES ('Kaveripattinam', 'auto', 'local', 40.00, 1.50, 18.00, 0.00, 1.25, 10.00)
ON CONFLICT (city, vehicle_type, trip_type) DO NOTHING;
