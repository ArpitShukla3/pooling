-- Enable extensions for geo-distance calculations
CREATE EXTENSION IF NOT EXISTS cube;
CREATE EXTENSION IF NOT EXISTS earthdistance;

-- =============================================
-- Cabs table
-- =============================================
CREATE TABLE IF NOT EXISTS cabs (
  id            SERIAL PRIMARY KEY,
  plate_number  VARCHAR(20) UNIQUE NOT NULL,
  seat_capacity INTEGER NOT NULL DEFAULT 4 CHECK (seat_capacity > 0),
  luggage_capacity INTEGER NOT NULL DEFAULT 6 CHECK (luggage_capacity > 0),
  status        VARCHAR(20) NOT NULL DEFAULT 'available'
                CHECK (status IN ('available', 'assigned', 'en_route', 'offline')),
  current_lat   DOUBLE PRECISION,
  current_lng   DOUBLE PRECISION,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================
-- Passengers table
-- =============================================
CREATE TABLE IF NOT EXISTS passengers (
  id                  SERIAL PRIMARY KEY,
  name                VARCHAR(100) NOT NULL,
  phone               VARCHAR(20),
  pickup_lat          DOUBLE PRECISION NOT NULL,
  pickup_lng          DOUBLE PRECISION NOT NULL,
  drop_lat            DOUBLE PRECISION NOT NULL,
  drop_lng            DOUBLE PRECISION NOT NULL,
  luggage_units       INTEGER NOT NULL DEFAULT 1 CHECK (luggage_units >= 0),
  seat_count          INTEGER NOT NULL DEFAULT 1 CHECK (seat_count > 0),
  detour_tolerance_km DOUBLE PRECISION NOT NULL DEFAULT 5.0 CHECK (detour_tolerance_km > 0),
  status              VARCHAR(20) NOT NULL DEFAULT 'active'
                      CHECK (status IN ('active', 'cancelled')),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================
-- Pools table
-- =============================================
CREATE TABLE IF NOT EXISTS pools (
  id              SERIAL PRIMARY KEY,
  cab_id          INTEGER REFERENCES cabs(id) ON DELETE SET NULL,
  status          VARCHAR(20) NOT NULL DEFAULT 'forming'
                  CHECK (status IN ('forming', 'confirmed', 'en_route', 'completed', 'cancelled')),
  route_order     JSONB DEFAULT '[]'::jsonb,
  total_distance  DOUBLE PRECISION DEFAULT 0,
  deviation_score DOUBLE PRECISION DEFAULT 0,
  seats_used      INTEGER NOT NULL DEFAULT 0,
  luggage_used    INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================
-- Rides table
-- =============================================
CREATE TABLE IF NOT EXISTS rides (
  id              SERIAL PRIMARY KEY,
  passenger_id    INTEGER NOT NULL REFERENCES passengers(id) ON DELETE CASCADE,
  pool_id         INTEGER REFERENCES pools(id) ON DELETE SET NULL,
  status          VARCHAR(20) NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'pooled', 'confirmed', 'en_route', 'completed', 'cancelled')),
  price           NUMERIC(10, 2),
  price_breakdown JSONB DEFAULT '{}'::jsonb,
  idempotency_key VARCHAR(100) UNIQUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================
-- Indexes
-- =============================================

-- Geo indexes on passenger pickup location (using earthdistance cube)
CREATE INDEX IF NOT EXISTS idx_passengers_pickup_geo
  ON passengers USING gist (ll_to_earth(pickup_lat, pickup_lng));

CREATE INDEX IF NOT EXISTS idx_passengers_drop_geo
  ON passengers USING gist (ll_to_earth(drop_lat, drop_lng));

-- Composite index on rides (pool_id + status)
CREATE INDEX IF NOT EXISTS idx_rides_pool_status
  ON rides (pool_id, status);

-- Index on rides status + created_at (time window queries)
CREATE INDEX IF NOT EXISTS idx_rides_status_created
  ON rides (status, created_at);

-- Index on pools status
CREATE INDEX IF NOT EXISTS idx_pools_status
  ON pools (status);

-- Index on passengers status
CREATE INDEX IF NOT EXISTS idx_passengers_status
  ON passengers (status);

-- Index on cabs status
CREATE INDEX IF NOT EXISTS idx_cabs_status
  ON cabs (status);

-- =============================================
-- Updated_at trigger function
-- =============================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_cabs_updated_at BEFORE UPDATE ON cabs
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_passengers_updated_at BEFORE UPDATE ON passengers
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_pools_updated_at BEFORE UPDATE ON pools
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_rides_updated_at BEFORE UPDATE ON rides
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
