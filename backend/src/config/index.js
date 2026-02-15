const config = {
  port: process.env.PORT || 3001,
  nodeEnv: process.env.NODE_ENV || 'development',

  db: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT, 10) || 5432,
    user: process.env.DB_USER || 'ridepooling',
    password: process.env.DB_PASSWORD || 'ridepooling123',
    database: process.env.DB_NAME || 'ridepooling',
    max: 20, // connection pool size
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  },

  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT, 10) || 6379,
    maxRetriesPerRequest: null, // required by BullMQ
  },

  pricing: {
    baseFare: 50,          // INR
    perKmRate: 12,         // INR per km
    luggageFeePerUnit: 20, // INR per luggage unit
    surgeThreshold: 0.8,   // demand ratio to trigger surge
    surgeMultiplierMax: 2.5,
    poolingDiscountPerPassenger: 0.08, // 8% discount per additional poolmate
    maxPoolingDiscount: 0.30,          // max 30% discount
  },

  pooling: {
    maxSeatsPerCab: 4,
    maxLuggagePerCab: 6,
    pickupProximityKm: 3,      // max distance between pickups to be poolable
    timeWindowMinutes: 15,      // time window for grouping
    maxDetourToleranceKm: 10,   // system-wide max
  },

  rateLimit: {
    windowMs: 1000,   // 1 second
    max: 100,         // 100 requests per second
  },

  idempotency: {
    ttlSeconds: 86400, // 24 hours
  },
};

module.exports = config;
