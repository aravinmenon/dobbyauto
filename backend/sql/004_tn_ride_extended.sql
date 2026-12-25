-- 004_tn_ride_extended.sql
-- Extended tables and columns for TN RIDE full platform

ALTER TABLE drivers
  ADD COLUMN IF NOT EXISTS vehicle_model VARCHAR(80),
  ADD COLUMN IF NOT EXISTS seating_capacity INTEGER DEFAULT 3,
  ADD COLUMN IF NOT EXISTS gov_id_number VARCHAR(40),
  ADD COLUMN IF NOT EXISTS bank_account VARCHAR(30),
  ADD COLUMN IF NOT EXISTS ifsc_code VARCHAR(20),
  ADD COLUMN IF NOT EXISTS wallet_balance NUMERIC(10, 2) DEFAULT 0.00;

ALTER TABLE trips
  ADD COLUMN IF NOT EXISTS coupon_code VARCHAR(30),
  ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(10, 2) DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS invoice_number VARCHAR(40);

CREATE TABLE IF NOT EXISTS cities (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  name_ta VARCHAR(80),
  tagline VARCHAR(150),
  lat NUMERIC(10, 6),
  lng NUMERIC(10, 6),
  starting_fare NUMERIC(10, 2) DEFAULT 149.00,
  is_popular BOOLEAN DEFAULT TRUE,
  color VARCHAR(20) DEFAULT '#FFD000'
);

CREATE TABLE IF NOT EXISTS travel_packages (
  id VARCHAR(64) PRIMARY KEY,
  title VARCHAR(150) NOT NULL,
  title_ta VARCHAR(150),
  from_city VARCHAR(80) NOT NULL,
  to_city VARCHAR(80) NOT NULL,
  duration VARCHAR(80) NOT NULL,
  vehicle_type VARCHAR(30) DEFAULT 'sedan',
  price NUMERIC(10, 2) NOT NULL,
  active BOOLEAN DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS coupons (
  id VARCHAR(64) PRIMARY KEY,
  code VARCHAR(30) UNIQUE NOT NULL,
  title VARCHAR(120) NOT NULL,
  discount_type VARCHAR(20) NOT NULL,
  discount_value NUMERIC(10, 2) NOT NULL,
  min_fare NUMERIC(10, 2) DEFAULT 0.00,
  max_discount NUMERIC(10, 2) DEFAULT 500.00,
  active BOOLEAN DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  target_role VARCHAR(20),
  title VARCHAR(120) NOT NULL,
  message TEXT NOT NULL,
  read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS withdrawal_requests (
  id UUID PRIMARY KEY,
  driver_id UUID NOT NULL,
  amount NUMERIC(10, 2) NOT NULL,
  upi_id VARCHAR(100),
  status VARCHAR(20) DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  processed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY,
  admin_id UUID NOT NULL,
  action VARCHAR(60) NOT NULL,
  details TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
