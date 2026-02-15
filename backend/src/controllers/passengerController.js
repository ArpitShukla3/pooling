const PassengerModel = require('../models/Passenger');
const RideModel = require('../models/Ride');

const passengerController = {
    /**
     * POST /passengers — Create a new passenger
     */
    async create(req, res) {
        const { name, phone, pickup_lat, pickup_lng, drop_lat, drop_lng,
            luggage_units, seat_count, detour_tolerance_km } = req.body;

        if (!name || pickup_lat == null || pickup_lng == null || drop_lat == null || drop_lng == null) {
            return res.status(400).json({ error: 'Missing required fields: name, pickup_lat, pickup_lng, drop_lat, drop_lng' });
        }

        const passenger = await PassengerModel.create({
            name, phone, pickup_lat, pickup_lng, drop_lat, drop_lng,
            luggage_units, seat_count, detour_tolerance_km,
        });

        res.status(201).json({ data: passenger });
    },

    /**
     * GET /passengers/:id — Get passenger by ID
     */
    async getById(req, res) {
        const passenger = await PassengerModel.findById(req.params.id);
        if (!passenger) {
            return res.status(404).json({ error: 'Passenger not found' });
        }
        res.json({ data: passenger });
    },

    /**
     * DELETE /passengers/:id — Cancel/delete a passenger and their rides
     */
    async cancel(req, res) {
        const passenger = await PassengerModel.findById(req.params.id);
        if (!passenger) {
            return res.status(404).json({ error: 'Passenger not found' });
        }

        // Cancel associated rides
        const cancelledRides = await RideModel.cancelByPassenger(passenger.id);

        // Cancel passenger
        const updated = await PassengerModel.cancel(passenger.id);

        // Trigger recompute for affected pools
        const affectedPoolIds = [...new Set(cancelledRides.filter(r => r.pool_id).map(r => r.pool_id))];

        res.json({
            data: updated,
            cancelledRides: cancelledRides.length,
            affectedPools: affectedPoolIds,
        });
    },
};

module.exports = passengerController;
