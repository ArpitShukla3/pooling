const rateLimit = require('express-rate-limit');
const config = require('../config');

/**
 * Rate limiter middleware
 * Default: 100 requests per 1 second window
 * Uses in-memory store. For Redis-backed store in production,
 * replace with rate-limit-redis.
 */
const rateLimiter = rateLimit({
    windowMs: config.rateLimit.windowMs,
    max: config.rateLimit.max,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        error: 'Too many requests',
        message: `Rate limit exceeded. Max ${config.rateLimit.max} requests per ${config.rateLimit.windowMs}ms`,
    },
    keyGenerator: (req) => {
        return req.ip || req.headers['x-forwarded-for'] || 'unknown';
    },
});

module.exports = rateLimiter;
