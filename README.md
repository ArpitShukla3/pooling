# Smart Airport Ride Pooling System

A production-grade ride pooling system for airport transfers. Groups passengers into shared cabs based on pickup proximity, destination terminal, time window, and capacity constraints — with dynamic pricing, real-time updates, and route optimization.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Node.js + Express |
| Frontend | React (Vite) |
| Database | PostgreSQL 16 (with `earthdistance` + `cube` extensions) |
| Cache/Queue | Redis 7 + BullMQ |
| Realtime | Socket.IO |
| API Docs | Swagger / OpenAPI 3.0 |
| Container | Docker + Docker Compose |

---

## Quick Start

### Option 1: Docker Compose (Recommended)

```bash
# Start PostgreSQL + Redis
docker compose up postgres redis -d

# Install and run backend
cd backend
npm install
npm run migrate
npm run seed
npm start &

# Start BullMQ worker (separate terminal)
npm run worker &

# Install and run frontend
cd ../frontend
npm install
npm run dev
```

### Option 2: Full Docker

```bash
docker compose up --build
```

### Access Points

| Service | URL |
|---------|-----|
| Frontend Dashboard | http://localhost:5173 |
| Backend API | http://localhost:3001 |
| Swagger Docs | http://localhost:3001/api-docs |
| Health Check | http://localhost:3001/health |

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     React Dashboard (5173)                  │
│  ┌──────────┬──────────┬──────────┬─────────────────────┐   │
│  │  Ride    │  Pool    │ Pricing  │  Admin Simulation   │   │
│  │ Request  │  View    │Breakdown │      Panel          │   │
│  └────┬─────┴────┬─────┴────┬─────┴──────────┬──────────┘   │
│       └──────────┴──────────┴────────────────┘              │
│                    Socket.IO + REST                         │
└────────────────────────┬────────────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────────────┐
│                Express API Gateway (3001)                    │
│  ┌──────────┬──────────┬──────────┬──────────────────────┐  │
│  │Rate Limit│Idempotent│  CORS    │   Helmet Security    │  │
│  └──────────┴──────────┴──────────┴──────────────────────┘  │
│                                                              │
│  ┌──────────────────────────────────────────────────────┐   │
│  │              Route Handlers                          │   │
│  │  /passengers  /rides  /pool  /simulate  /metrics     │   │
│  └───────────────────────┬──────────────────────────────┘   │
│                          │                                   │
│  ┌───────────┬───────────┴──────┬──────────────────────┐    │
│  │  Pooling  │   Route          │   Pricing Engine     │    │
│  │  Engine   │   Optimizer      │   (Strategy Pattern) │    │
│  │ (Greedy)  │   (NN-TSP)       │                      │    │
│  └─────┬─────┴────────┬─────────┴──────────────────────┘    │
│        │              │                                      │
│  ┌─────▼──────┐ ┌─────▼──────┐  ┌──────────────────────┐   │
│  │  Socket.IO  │ │ BullMQ     │  │ Cancellation Service │   │
│  │  (Observer) │ │ Workers    │  │ (Recompute + Notify) │   │
│  └─────────────┘ └─────┬──────┘  └──────────────────────┘   │
└─────────────────────────┼────────────────────────────────────┘
                          │
        ┌─────────────────┼────────────────┐
        │                 │                │
  ┌─────▼──────┐   ┌─────▼──────┐  ┌──────▼─────┐
  │ PostgreSQL │   │   Redis    │  │   Redis    │
  │   (5432)   │   │   Cache    │  │   Queue    │
  │  + GeoIdx  │   │   (6379)   │  │  (BullMQ)  │
  └────────────┘   └────────────┘  └────────────┘
```

---

## Pooling Algorithm

### Greedy Insertion Strategy

1. Fetch all **pending rides** (sorted by creation time)
2. For each pending ride, try to insert into existing pools:
   - ✅ **Seat capacity**: `pool.seats_used + ride.seats <= cab.capacity`
   - ✅ **Luggage capacity**: `pool.luggage_used + ride.luggage <= cab.luggage_cap`
   - ✅ **Pickup proximity**: pickup within 3km of existing pool pickups (Haversine)
   - ✅ **Destination proximity**: drops within 2km of each other
   - ✅ **Detour tolerance**: route deviation doesn't exceed any passenger's max detour
3. If no pool fits → create new pool with next available cab (**Factory pattern**)
4. Optimize route within each pool using **Nearest-Neighbor TSP**

### Complexity

| Operation | Time | Space |
|-----------|------|-------|
| Pool matching | O(R × P) | O(R + P) |
| Route optimization (NN-TSP) | O(N²) | O(N²) |
| Distance matrix | O(N²) | O(N²) |
| Overall | O(R × P × N²) | O(R + P + N²) |

Where R = rides, P = pools, N = stops per pool (typically ≤ 8).

---

## Pricing Engine

Uses the **Strategy Pattern** with two pricing strategies:

### Formula

```
price = (base_fare + distance × per_km_rate + luggage_units × luggage_fee)
        × surge_multiplier
        − pooling_discount
```

### Pricing Parameters

| Parameter | Value |
|-----------|-------|
| Base Fare | ₹50 |
| Per KM Rate | ₹12/km |
| Luggage Fee | ₹20/unit |
| Surge Threshold | 80% demand/supply ratio |
| Max Surge | 2.5× |
| Pooling Discount | 8% per additional poolmate (max 30%) |

### Surge Logic

- Demand ratio = `active_rides / available_cabs`
- If ratio > 0.8: `surge = 1.0 + (ratio - 0.8) × 1.5`
- Capped at 2.5×

---

## Database Schema

### Tables

| Table | Key Columns | Indexes |
|-------|------------|---------|
| **cabs** | id, plate_number, seat_capacity, luggage_capacity, status | status |
| **passengers** | id, name, pickup_lat/lng, drop_lat/lng, luggage_units, seat_count, detour_tolerance_km | GiST geo on pickup/drop |
| **pools** | id, cab_id, status, route_order (JSONB), total_distance, deviation_score | status |
| **rides** | id, passenger_id, pool_id, status, price, price_breakdown (JSONB), idempotency_key | (pool_id, status), (status, created_at) |

### Geo Indexing

Uses PostgreSQL `earthdistance` + `cube` extensions for O(log n) proximity queries:
```sql
CREATE INDEX idx_passengers_pickup_geo
  ON passengers USING gist (ll_to_earth(pickup_lat, pickup_lng));
```

---

## Concurrency & Scaling

| Mechanism | Implementation |
|-----------|---------------|
| **Distributed Lock** | Redis `SET NX EX` for pooling computation |
| **Idempotent APIs** | Idempotency-Key header cached in Redis (24h TTL) |
| **Rate Limiting** | 100 req/s per IP (express-rate-limit) |
| **Queue Workers** | BullMQ with 5 concurrent workers, 3 retry attempts |
| **Connection Pool** | pg Pool with 20 max connections |
| **Horizontal Scaling** | Stateless Express servers behind load balancer |
| **Event Streaming** | Socket.IO for real-time updates |

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | `/passengers` | Create passenger |
| GET | `/passengers/:id` | Get passenger |
| DELETE | `/passengers/:id` | Cancel passenger + rides |
| POST | `/rides/request` | Request ride (queues pooling) |
| GET | `/rides/:id` | Get ride details |
| POST | `/rides/cancel` | Cancel ride, recompute pool |
| GET | `/rides/available-pools` | List available pools |
| POST | `/pool/compute` | Trigger pool computation |
| GET | `/pool/:id` | Get pool details |
| POST | `/simulate/bulk-requests` | Bulk simulation |
| GET | `/metrics` | System metrics |

Full OpenAPI spec at [/api-docs](http://localhost:3001/api-docs)

---

## Design Patterns

| Pattern | Usage |
|---------|-------|
| **Strategy** | PricingEngine — StandardPricing vs SurgePricing |
| **Factory** | Cab allocation — assigns from available pool |
| **Observer** | Socket.IO events for real-time ride/pool updates |
| **Repository** | Model layer abstracts database queries |

---

## Assumptions

1. All passengers are heading **to the airport** (one-directional model)
2. Airport has 2 terminals (configurable)
3. Pickup proximity radius: 3km
4. Max 4 seats and 6 luggage units per cab
5. No external map/routing API — distances computed via Haversine
6. Time window for pooling: 15 minutes
7. Pricing in INR (Indian Rupees)
8. Cabs are pre-seeded; in production, a cab management service would handle registration

---

## Sample Test Data

The seed script (`npm run seed`) creates:
- **10 cabs** with random locations near Bangalore
- **16 passengers** with pickups around Bangalore city center, drops at Terminal 1/2

### Quick Test Flow

```bash
# 1. Create a passenger
curl -X POST http://localhost:3001/passengers \
  -H 'Content-Type: application/json' \
  -d '{"name":"Test User","pickup_lat":12.97,"pickup_lng":77.59,"drop_lat":13.1989,"drop_lng":77.7068,"luggage_units":1,"seat_count":1,"detour_tolerance_km":5}'

# 2. Request a ride
curl -X POST http://localhost:3001/rides/request \
  -H 'Content-Type: application/json' \
  -d '{"passenger_id":1}'

# 3. Compute pools
curl -X POST http://localhost:3001/pool/compute

# 4. View metrics
curl http://localhost:3001/metrics

# 5. Bulk simulate (20 rides)
curl -X POST http://localhost:3001/simulate/bulk-requests \
  -H 'Content-Type: application/json' -d '{"count":20}'
```

---

## Project Structure

```
hintro/
├── docker-compose.yml
├── README.md
├── backend/
│   ├── package.json
│   ├── Dockerfile
│   ├── .env
│   └── src/
│       ├── index.js           # Express + Socket.IO entry
│       ├── config/             # App config, Redis client
│       ├── db/
│       │   ├── pool.js         # PostgreSQL connection pool
│       │   ├── migrate.js      # Migration runner
│       │   ├── seed.js         # Sample data seeder
│       │   └── migrations/     # SQL migration files
│       ├── models/             # Passenger, Ride, Pool, Cab
│       ├── routes/             # Express route definitions
│       ├── controllers/        # Request handlers
│       ├── services/
│       │   ├── poolingEngine.js
│       │   ├── routeOptimizer.js
│       │   ├── pricingEngine.js
│       │   └── cancellation.js
│       ├── workers/            # BullMQ worker
│       ├── middleware/         # Rate limiter, idempotency
│       ├── socket/             # Socket.IO handlers
│       ├── utils/              # Haversine, geo helpers
│       └── docs/               # Swagger spec
└── frontend/
    ├── package.json
    ├── Dockerfile
    ├── vite.config.js
    └── src/
        ├── App.jsx
        ├── index.css           # Design system
        ├── pages/
        │   ├── RideRequest.jsx
        │   ├── PoolView.jsx
        │   ├── PricingBreakdown.jsx
        │   └── AdminSimulation.jsx
        └── services/           # API + Socket.IO client
```
# pooling
