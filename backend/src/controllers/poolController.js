const PoolModel = require('../models/Pool');
const RideModel = require('../models/Ride');
const PoolingEngine = require('../services/poolingEngine');

const poolController = {
    /**
     * POST /pool/compute — Trigger pooling computation
     */
    async compute(req, res) {
        const io = req.app.get('io');
        const engine = new PoolingEngine(io);
        const result = await engine.computePools();

        res.json({
            data: result,
            message: `Pooling complete: ${result.ridesAssigned} rides assigned to ${result.poolsCreated} new pools`,
        });
    },

    /**
     * GET /pool/:id — Get pool details with rides
     */
    async getById(req, res) {
        const pool = await PoolModel.findById(req.params.id);
        if (!pool) {
            return res.status(404).json({ error: 'Pool not found' });
        }

        const rides = await RideModel.findByPoolId(pool.id);
        res.json({
            data: {
                ...pool,
                rides: rides.map(r => ({
                    id: r.id,
                    passenger: r.passenger_name,
                    status: r.status,
                    price: r.price,
                    priceBreakdown: r.price_breakdown,
                    pickup: { lat: r.pickup_lat, lng: r.pickup_lng },
                    drop: { lat: r.drop_lat, lng: r.drop_lng },
                })),
            },
        });
    },
};

module.exports = poolController;
