const { v4: uuidv4 } = require('uuid');
const RideModel = require('../models/Ride');
const PassengerModel = require('../models/Passenger');
const PoolModel = require('../models/Pool');
const CancellationService = require('../services/cancellation');
const { Queue } = require('bullmq');
const config = require('../config');

// BullMQ queue for async pooling
const poolingQueue = new Queue('pooling', {
    connection: { host: config.redis.host, port: config.redis.port },
});

const rideController = {
    /**
     * POST /rides/request — Request a new ride
     * Queues a pooling job for async processing
     */
    async requestRide(req, res) {
        const { passenger_id } = req.body;
        const idempotencyKey = req.headers['idempotency-key'] || uuidv4();

        if (!passenger_id) {
            return res.status(400).json({ error: 'passenger_id is required' });
        }

        // Check if passenger exists and is active
        const passenger = await PassengerModel.findById(passenger_id);
        if (!passenger) {
            return res.status(404).json({ error: 'Passenger not found' });
        }
        if (passenger.status === 'cancelled') {
            return res.status(400).json({ error: 'Passenger is cancelled' });
        }

        // Check for existing ride with same idempotency key
        const existing = await RideModel.findByIdempotencyKey(idempotencyKey);
        if (existing) {
            return res.json({ data: existing, message: 'Ride already exists (idempotent)' });
        }

        // Create ride
        const ride = await RideModel.create({ passenger_id, idempotency_key: idempotencyKey });

        // Queue pooling computation
        await poolingQueue.add('compute-pool', { rideId: ride.id }, {
            attempts: 3,
            backoff: { type: 'exponential', delay: 1000 },
            removeOnComplete: 100,
            removeOnFail: 50,
        });

        res.status(201).json({
            data: ride,
            message: 'Ride requested. Pooling computation queued.',
        });
    },

    /**
     * GET /rides/:id — Get ride details
     */
    async getById(req, res) {
        const ride = await RideModel.findById(req.params.id);
        if (!ride) {
            return res.status(404).json({ error: 'Ride not found' });
        }

        // Enrich with pool info if assigned
        let pool = null;
        if (ride.pool_id) {
            pool = await PoolModel.findById(ride.pool_id);
        }

        res.json({ data: { ...ride, pool } });
    },

    /**
     * POST /rides/cancel — Cancel a ride
     */
    async cancelRide(req, res) {
        const { ride_id } = req.body;
        if (!ride_id) {
            return res.status(400).json({ error: 'ride_id is required' });
        }

        const io = req.app.get('io');
        const cancellationService = new CancellationService(io);
        const result = await cancellationService.cancelRide(ride_id);

        res.json({ data: result });
    },

    /**
     * GET /rides/available-pools — List pools with available capacity
     */
    async availablePools(req, res) {
        const pools = await PoolModel.findAvailable();

        // Enrich with ride details
        const enriched = await Promise.all(pools.map(async (pool) => {
            const rides = await RideModel.findByPoolId(pool.id);
            return {
                ...pool,
                rides: rides.map(r => ({
                    id: r.id,
                    passenger: r.passenger_name,
                    status: r.status,
                    price: r.price,
                })),
            };
        }));

        res.json({ data: enriched });
    },
};

module.exports = rideController;
