const PassengerModel = require('../models/Passenger');
const RideModel = require('../models/Ride');
const PoolModel = require('../models/Pool');
const CabModel = require('../models/Cab');
const { v4: uuidv4 } = require('uuid');
const redis = require('../config/redis');

const adminController = {
    /**
     * POST /simulate/bulk-requests — Generate bulk ride requests for load testing
     */
    async bulkSimulate(req, res) {
        const { count = 10 } = req.body;
        const numRequests = Math.min(count, 100); // Cap at 100 per call

        const io = req.app.get('io');

        // Airport terminals (Bangalore Airport)
        const terminals = [
            { lat: 13.1989, lng: 77.7068, name: 'Terminal 1' },
            { lat: 13.2000, lng: 77.7100, name: 'Terminal 2' },
        ];

        const results = [];

        for (let i = 0; i < numRequests; i++) {
            try {
                // Generate random passenger near city center
                const pickupLat = 12.96 + Math.random() * 0.06;
                const pickupLng = 77.56 + Math.random() * 0.08;
                const terminal = terminals[Math.floor(Math.random() * terminals.length)];

                const passenger = await PassengerModel.create({
                    name: `SimPassenger-${uuidv4().substring(0, 8)}`,
                    phone: `+91-${Math.floor(9000000000 + Math.random() * 1000000000)}`,
                    pickup_lat: pickupLat,
                    pickup_lng: pickupLng,
                    drop_lat: terminal.lat,
                    drop_lng: terminal.lng,
                    luggage_units: 1 + Math.floor(Math.random() * 3),
                    seat_count: 1,
                    detour_tolerance_km: 3 + Math.random() * 7,
                });

                const ride = await RideModel.create({
                    passenger_id: passenger.id,
                    idempotency_key: uuidv4(),
                });

                results.push({ passengerId: passenger.id, rideId: ride.id, status: 'pending' });
            } catch (err) {
                results.push({ error: err.message });
            }
        }

        // Notify via socket
        if (io) {
            io.emit('simulation:completed', {
                count: numRequests,
                successful: results.filter(r => !r.error).length,
                timestamp: new Date().toISOString(),
            });
        }

        res.json({
            data: {
                requested: numRequests,
                created: results.filter(r => !r.error).length,
                results,
            },
            message: `Created ${results.filter(r => !r.error).length} ride requests. Run POST /pool/compute to pool them.`,
        });
    },

    /**
     * GET /metrics — System metrics and stats
     */
    async getMetrics(req, res) {
        const [rideStats, poolStats, cabStats] = await Promise.all([
            RideModel.getStats(),
            PoolModel.getStats(),
            CabModel.getStats(),
        ]);

        // Get last pooling run from cache
        let lastPoolingRun = null;
        const cached = await redis.get('cache:pooling:lastRun');
        if (cached) {
            lastPoolingRun = JSON.parse(cached);
        }

        // Redis info
        const redisInfo = await redis.info('memory');
        const memMatch = redisInfo.match(/used_memory_human:(\S+)/);

        res.json({
            data: {
                rides: rideStats,
                pools: poolStats,
                cabs: cabStats,
                lastPoolingRun,
                redis: {
                    memoryUsed: memMatch ? memMatch[1] : 'unknown',
                },
                server: {
                    uptime: process.uptime(),
                    nodeVersion: process.version,
                    memoryUsage: process.memoryUsage(),
                },
            },
        });
    },
};

module.exports = adminController;
