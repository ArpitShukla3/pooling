const { query, getClient } = require('../db/pool');

const RideModel = {
    async create({ passenger_id, idempotency_key }) {
        const result = await query(
            `INSERT INTO rides (passenger_id, status, idempotency_key)
       VALUES ($1, 'pending', $2)
       RETURNING *`,
            [passenger_id, idempotency_key]
        );
        return result.rows[0];
    },

    async findById(id) {
        const result = await query(
            `SELECT r.*, p.name as passenger_name, p.pickup_lat, p.pickup_lng,
              p.drop_lat, p.drop_lng, p.luggage_units, p.seat_count, p.detour_tolerance_km
       FROM rides r
       JOIN passengers p ON r.passenger_id = p.id
       WHERE r.id = $1`,
            [id]
        );
        return result.rows[0] || null;
    },

    async findByIdempotencyKey(key) {
        if (!key) return null;
        const result = await query(
            'SELECT * FROM rides WHERE idempotency_key = $1',
            [key]
        );
        return result.rows[0] || null;
    },

    async findPending() {
        const result = await query(
            `SELECT r.*, p.name as passenger_name, p.pickup_lat, p.pickup_lng,
              p.drop_lat, p.drop_lng, p.luggage_units, p.seat_count, p.detour_tolerance_km
       FROM rides r
       JOIN passengers p ON r.passenger_id = p.id
       WHERE r.status = 'pending'
       ORDER BY r.created_at ASC`
        );
        return result.rows;
    },

    async updateStatus(id, status) {
        const result = await query(
            `UPDATE rides SET status = $2 WHERE id = $1 RETURNING *`,
            [id, status]
        );
        return result.rows[0] || null;
    },

    async assignToPool(rideId, poolId, price, priceBreakdown) {
        const result = await query(
            `UPDATE rides SET pool_id = $2, status = 'pooled', price = $3, price_breakdown = $4
       WHERE id = $1 RETURNING *`,
            [rideId, poolId, price, JSON.stringify(priceBreakdown)]
        );
        return result.rows[0] || null;
    },

    async cancelByPassenger(passengerId) {
        const result = await query(
            `UPDATE rides SET status = 'cancelled'
       WHERE passenger_id = $1 AND status IN ('pending', 'pooled', 'confirmed')
       RETURNING *`,
            [passengerId]
        );
        return result.rows;
    },

    async findByPoolId(poolId) {
        const result = await query(
            `SELECT r.*, p.name as passenger_name, p.pickup_lat, p.pickup_lng,
              p.drop_lat, p.drop_lng, p.luggage_units, p.seat_count, p.detour_tolerance_km
       FROM rides r
       JOIN passengers p ON r.passenger_id = p.id
       WHERE r.pool_id = $1 AND r.status != 'cancelled'`,
            [poolId]
        );
        return result.rows;
    },

    async getStats() {
        const result = await query(`
      SELECT 
        COUNT(*) as total_rides,
        COUNT(*) FILTER (WHERE status = 'pending') as pending,
        COUNT(*) FILTER (WHERE status = 'pooled') as pooled,
        COUNT(*) FILTER (WHERE status = 'confirmed') as confirmed,
        COUNT(*) FILTER (WHERE status = 'cancelled') as cancelled,
        COUNT(*) FILTER (WHERE status = 'completed') as completed,
        COALESCE(AVG(price), 0) as avg_price
      FROM rides
    `);
        return result.rows[0];
    },
};

module.exports = RideModel;
