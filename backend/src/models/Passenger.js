const { query, getClient } = require('../db/pool');

const PassengerModel = {
    async create({ name, phone, pickup_lat, pickup_lng, drop_lat, drop_lng, luggage_units, seat_count, detour_tolerance_km }) {
        const result = await query(
            `INSERT INTO passengers (name, phone, pickup_lat, pickup_lng, drop_lat, drop_lng, luggage_units, seat_count, detour_tolerance_km)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
            [name, phone, pickup_lat, pickup_lng, drop_lat, drop_lng,
                luggage_units || 1, seat_count || 1, detour_tolerance_km || 5.0]
        );
        return result.rows[0];
    },

    async findById(id) {
        const result = await query('SELECT * FROM passengers WHERE id = $1', [id]);
        return result.rows[0] || null;
    },

    async cancel(id) {
        const result = await query(
            `UPDATE passengers SET status = 'cancelled' WHERE id = $1 RETURNING *`,
            [id]
        );
        return result.rows[0] || null;
    },

    async findActive() {
        const result = await query(
            `SELECT * FROM passengers WHERE status = 'active' ORDER BY created_at DESC`
        );
        return result.rows;
    },

    async findNearby(lat, lng, radiusKm) {
        // Uses earthdistance extension for geo-proximity queries
        const result = await query(
            `SELECT *, 
        (earth_distance(ll_to_earth($1, $2), ll_to_earth(pickup_lat, pickup_lng)) / 1000.0) AS distance_km
       FROM passengers
       WHERE status = 'active'
         AND earth_distance(ll_to_earth($1, $2), ll_to_earth(pickup_lat, pickup_lng)) <= $3 * 1000.0
       ORDER BY distance_km ASC`,
            [lat, lng, radiusKm]
        );
        return result.rows;
    },
};

module.exports = PassengerModel;
