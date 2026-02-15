const redis = require('../config/redis');
const config = require('../config');

/**
 * Idempotency middleware
 *
 * If a request includes an `Idempotency-Key` header:
 *   - If the key exists in Redis → return the cached response
 *   - Otherwise → execute the handler and cache the response
 *
 * This ensures POST requests are safe to retry without side effects.
 * TTL: 24 hours (configurable)
 */
function idempotency(req, res, next) {
    const key = req.headers['idempotency-key'];
    if (!key) {
        return next();
    }

    const cacheKey = `idempotency:${key}`;

    redis.get(cacheKey).then((cached) => {
        if (cached) {
            const data = JSON.parse(cached);
            res.status(data.statusCode).json(data.body);
            return;
        }

        // Override res.json to capture the response
        const originalJson = res.json.bind(res);
        res.json = (body) => {
            const responseData = {
                statusCode: res.statusCode,
                body,
            };
            redis.setex(cacheKey, config.idempotency.ttlSeconds, JSON.stringify(responseData)).catch(() => { });
            return originalJson(body);
        };

        next();
    }).catch(() => {
        // If Redis is down, still process the request
        next();
    });
}

module.exports = idempotency;
