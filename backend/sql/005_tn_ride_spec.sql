-- 005_tn_ride_spec.sql
-- Remaining TN RIDE tables, fare fields, statuses, and seed data.

ALTER TABLE drivers DROP CONSTRAINT IF EXISTS drivers_vehicle_type_check;
ALTER TABLE drivers
  ADD CONSTRAINT drivers_vehicle_type_check
  CHECK (vehicle_type IN ('auto', 'mini', 'sedan', 'suv', 'van', 'tempo'));

ALTER TABLE fare_configs DROP CONSTRAINT IF EXISTS fare_configs_vehicle_type_check;
ALTER TABLE fare_configs
  ADD CONSTRAINT fare_configs_vehicle_type_check
  CHECK (vehicle_type IN ('auto', 'mini', 'sedan', 'suv', 'van', 'tempo'));

ALTER TABLE fare_configs DROP CONSTRAINT IF EXISTS fare_configs_trip_type_check;
ALTER TABLE fare_configs
  ADD CONSTRAINT fare_configs_trip_type_check
  CHECK (trip_type IN ('local', 'outstation', 'oneway', 'roundtrip', 'rental', 'airport', 'scheduled'));

ALTER TABLE driver_documents DROP CONSTRAINT IF EXISTS driver_documents_doc_type_check;
ALTER TABLE driver_documents
  ADD CONSTRAINT driver_documents_doc_type_check
  CHECK (doc_type IN ('dl', 'rc', 'insurance', 'permit', 'photo', 'fitness', 'gov_id'));

ALTER TABLE trips DROP CONSTRAINT IF EXISTS trips_payment_method_check;
ALTER TABLE trips
  ADD CONSTRAINT trips_payment_method_check
  CHECK (payment_method IN ('cash', 'upi', 'online'));

ALTER TABLE users ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE driver_documents ADD COLUMN IF NOT EXISTS expires_at DATE;
ALTER TABLE fare_configs ADD COLUMN IF NOT EXISTS min_fare NUMERIC(10, 2) DEFAULT 0;
ALTER TABLE fare_configs ADD COLUMN IF NOT EXISTS hourly_rate NUMERIC(10, 2) DEFAULT 0;
ALTER TABLE fare_configs ADD COLUMN IF NOT EXISTS waiting_charge NUMERIC(10, 2) DEFAULT 0;
ALTER TABLE fare_configs ADD COLUMN IF NOT EXISTS cancellation_fee NUMERIC(10, 2) DEFAULT 0;
ALTER TABLE fare_configs ADD COLUMN IF NOT EXISTS driver_allowance NUMERIC(10, 2) DEFAULT 0;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS fare_breakdown JSONB;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS rental_hours INTEGER;

CREATE TABLE IF NOT EXISTS vehicle_categories (
  id VARCHAR(32) PRIMARY KEY,
  name VARCHAR(40) NOT NULL,
  seats INTEGER NOT NULL,
  image_url TEXT,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id UUID REFERENCES drivers(user_id) ON DELETE SET NULL,
  category_id VARCHAR(32) REFERENCES vehicle_categories(id),
  vehicle_number VARCHAR(30) NOT NULL,
  model VARCHAR(80),
  seats INTEGER,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS booking_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  status VARCHAR(30) NOT NULL,
  actor_role VARCHAR(20),
  actor_id UUID,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS driver_locations (
  driver_id UUID PRIMARY KEY REFERENCES drivers(user_id) ON DELETE CASCADE,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  heading DOUBLE PRECISION DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID REFERENCES trips(id) ON DELETE SET NULL,
  customer_id UUID REFERENCES users(id),
  amount NUMERIC(10, 2) NOT NULL,
  method VARCHAR(20) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  provider_ref VARCHAR(80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS driver_earnings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id UUID NOT NULL REFERENCES drivers(user_id) ON DELETE CASCADE,
  trip_id UUID REFERENCES trips(id) ON DELETE SET NULL,
  gross_amount NUMERIC(10, 2) NOT NULL,
  commission_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  incentive_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  net_amount NUMERIC(10, 2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS destinations (
  id VARCHAR(64) PRIMARY KEY,
  city_id VARCHAR(64) REFERENCES cities(id) ON DELETE SET NULL,
  name VARCHAR(120) NOT NULL,
  name_ta VARCHAR(120),
  lat NUMERIC(10, 6),
  lng NUMERIC(10, 6)
);

CREATE TABLE IF NOT EXISTS banners (
  id VARCHAR(64) PRIMARY KEY,
  title VARCHAR(120) NOT NULL,
  subtitle VARCHAR(200),
  badge VARCHAR(80),
  theme VARCHAR(20) DEFAULT 'yellow',
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS saved_addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label VARCHAR(40) NOT NULL,
  address TEXT NOT NULL,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  is_favourite BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  trip_id UUID REFERENCES trips(id) ON DELETE SET NULL,
  category VARCHAR(50) NOT NULL,
  description TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'open',
  admin_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_status_history_trip ON booking_status_history(trip_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_trip ON payments(trip_id);
CREATE INDEX IF NOT EXISTS idx_saved_addresses_user ON saved_addresses(user_id);
CREATE INDEX IF NOT EXISTS idx_support_tickets_user ON support_tickets(user_id, created_at DESC);

INSERT INTO vehicle_categories (id, name, seats, description) VALUES
  ('auto', 'Auto', 3, 'Local autos for short city hops'),
  ('mini', 'Mini', 4, 'Compact hatchbacks'),
  ('sedan', 'Sedan', 4, 'Comfort sedans'),
  ('suv', 'SUV', 6, 'Family and hill trips'),
  ('van', 'Van', 8, 'Group travel'),
  ('tempo', 'Tempo Traveller', 12, 'Large group tours')
ON CONFLICT (id) DO NOTHING;

INSERT INTO fare_configs (city, vehicle_type, trip_type, base_fare, base_km, per_km_rate, per_min_rate, night_multiplier, commission_percent, min_fare, hourly_rate)
VALUES
  ('Kaveripattinam', 'auto', 'local', 40, 1.5, 18, 0, 1.25, 10, 40, 0),
  ('Kaveripattinam', 'mini', 'local', 199, 4, 22, 0, 1.25, 10, 199, 180),
  ('Kaveripattinam', 'sedan', 'local', 249, 4, 24, 0, 1.25, 10, 249, 220),
  ('Kaveripattinam', 'suv', 'local', 499, 5, 35, 0, 1.25, 10, 499, 350),
  ('Kaveripattinam', 'van', 'local', 699, 6, 38, 0, 1.25, 10, 699, 420),
  ('Kaveripattinam', 'tempo', 'local', 899, 8, 42, 0, 1.25, 10, 899, 550)
ON CONFLICT (city, vehicle_type, trip_type) DO NOTHING;

INSERT INTO cities (id, name, name_ta, tagline, lat, lng, starting_fare) VALUES
  ('city-salem', 'Salem', 'சேலம்', 'Steel City & Yercaud Gateway', 11.6643, 78.1460, 149),
  ('city-chennai', 'Chennai', 'சென்னை', 'Marina, Airport & IT Corridor', 13.0827, 80.2707, 249),
  ('city-coimbatore', 'Coimbatore', 'கோயம்புத்தூர்', 'Manchester of South India', 11.0168, 76.9558, 199),
  ('city-madurai', 'Madurai', 'மதுரை', 'Temple City & Heritage Hub', 9.9252, 78.1198, 179),
  ('city-trichy', 'Trichy', 'திருச்சி', 'Rockfort & Cauvery Delta', 10.7905, 78.7047, 169),
  ('city-erode', 'Erode', 'ஈரோடு', 'Turmeric & Textile Hub', 11.3410, 77.7172, 149),
  ('city-namakkal', 'Namakkal', 'நாமக்கல்', 'Kolli Hills & Fort City', 11.2189, 78.1674, 139),
  ('city-ooty', 'Ooty', 'ஊட்டி', 'Queen of Hill Stations', 11.4102, 76.6950, 499),
  ('city-kodaikanal', 'Kodaikanal', 'கொடைக்கானல்', 'Princess of Hill Stations', 10.2381, 77.4892, 549)
ON CONFLICT (id) DO NOTHING;

INSERT INTO destinations (id, city_id, name, name_ta, lat, lng) VALUES
  ('dest-yercaud', 'city-salem', 'Yercaud', 'ஏற்காடு', 11.7753, 78.2093),
  ('dest-ooty', 'city-ooty', 'Ooty Lake', 'ஊட்டி ஏரி', 11.4102, 76.6950),
  ('dest-marina', 'city-chennai', 'Marina Beach', 'மெரினா கடற்கரை', 13.0500, 80.2824),
  ('dest-meenakshi', 'city-madurai', 'Meenakshi Temple', 'மீனாட்சி அம்மன்', 9.9195, 78.1193)
ON CONFLICT (id) DO NOTHING;

INSERT INTO banners (id, title, subtitle, badge, theme) VALUES
  ('bnr-1', 'TN RIDE Express', 'Zero surge local autos and cabs across Tamil Nadu', 'FLAT ₹50 OFF • CODE: TNRIDE50', 'yellow'),
  ('bnr-2', 'Hill Station Specials', 'Ooty, Kodaikanal and Yercaud outstation packages', 'STARTING ₹2,199', 'dark')
ON CONFLICT (id) DO NOTHING;

INSERT INTO coupons (id, code, title, discount_type, discount_value, min_fare, max_discount) VALUES
  ('cpn-1', 'TNRIDE50', 'Flat ₹50 Off on Local Rides', 'flat', 50, 100, 50),
  ('cpn-2', 'FIRST20', '20% Off (up to ₹100) on First Ride', 'percent', 20, 80, 100),
  ('cpn-3', 'OUTSTATION150', '₹150 Off on Outstation and Packages', 'flat', 150, 500, 150)
ON CONFLICT (id) DO NOTHING;

INSERT INTO travel_packages (id, title, title_ta, from_city, to_city, duration, vehicle_type, price) VALUES
  ('pkg-yercaud', 'Salem to Yercaud Hill Escape', 'சேலம் - ஏற்காடு மலைப்பயணம்', 'Salem', 'Yercaud', '1 Day (8 Hrs / 80 Km)', 'sedan', 2499),
  ('pkg-ooty', 'Coimbatore to Ooty and Coonoor', 'கோவை - ஊட்டி சுற்றுலா', 'Coimbatore', 'Ooty', '2 Days / 1 Night', 'suv', 5499),
  ('pkg-hogenakkal', 'Kaveripattinam to Hogenakkal Falls', 'ஒகேனக்கல் அருவி பயணம்', 'Kaveripattinam', 'Hogenakkal', '1 Day (10 Hrs)', 'mini', 2199)
ON CONFLICT (id) DO NOTHING;
