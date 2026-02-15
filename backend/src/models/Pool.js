const { query } = require('../db/pool');

const PoolModel = {
    async create({ cab_id, seats_used, luggage_used }) {
        const result = await query(
            `INSERT INTO pools (cab_id, status, seats_used, luggage_used)
       VALUES ($1, 'forming', $2, $3)
       RETURNING *`,
            [cab_id, seats_used || 0, luggage_used || 0]
        );
        return result.rows[0];
    },

    async findById(id) {
        const result = await query(
            `SELECT p.*, c.plate_number, c.seat_capacity, c.luggage_capacity
       FROM pools p
       LEFT JOIN cabs c ON p.cab_id = c.id
       WHERE p.id = $1`,
            [id]
        );
        return result.rows[0] || null;
    },

    async findForming() {
        const result = await query(
            `SELECT p.*, c.plate_number, c.seat_capacity, c.luggage_capacity
       FROM pools p
       LEFT JOIN cabs c ON p.cab_id = c.id
       WHERE p.status = 'forming'
       ORDER BY p.created_at ASC`
        );
        return result.rows;
    },

    async findAvailable() {
        const result = await query(
            `SELECT p.*, c.plate_number, c.seat_capacity, c.luggage_capacity,
        (c.seat_capacity - p.seats_used) AS available_seats,
        (c.luggage_capacity - p.luggage_used) AS available_luggage
       FROM pools p
       JOIN cabs c ON p.cab_id = c.id
       WHERE p.status IN ('forming', 'confirmed')
         AND p.seats_used < c.seat_capacity
       ORDER BY p.created_at ASC`
        );
        return result.rows;
    },

    async updateRoute(poolId, routeOrder, totalDistance, deviationScore) {
        const result = await query(
            `UPDATE pools
       SET route_order = $2, total_distance = $3, deviation_score = $4
       WHERE id = $1 RETURNING *`,
            [poolId, JSON.stringify(routeOrder), totalDistance, deviationScore]
        );
        return result.rows[0] || null;
    },

    async updateCapacity(poolId, seatsUsed, luggageUsed) {
        const result = await query(
            `UPDATE pools SET seats_used = $2, luggage_used = $3
       WHERE id = $1 RETURNING *`,
            [poolId, seatsUsed, luggageUsed]
        );
        return result.rows[0] || null;
    },

    async updateStatus(poolId, status) {
        const result = await query(
            `UPDATE pools SET status = $2 WHERE id = $1 RETURNING *`,
            [poolId, status]
        );
        return result.rows[0] || null;
    },

    async cancelIfEmpty(poolId) {
        // Cancel pool if no active rides remain
        const { rows } = await query(
            `SELECT COUNT(*) as cnt FROM rides WHERE pool_id = $1 AND status != 'cancelled'`,
            [poolId]
        );
        if (parseInt(rows[0].cnt, 10) === 0) {
            await query(
                `UPDATE pools SET status = 'cancelled' WHERE id = $1`,
                [poolId]
            );
            return true;
        }
        return false;
    },

    async getStats() {
        const result = await query(`
      SELECT
        COUNT(*) as total_pools,
        COUNT(*) FILTER (WHERE status = 'forming') as forming,
        COUNT(*) FILTER (WHERE status = 'confirmed') as confirmed,
        COUNT(*) FILTER (WHERE status = 'cancelled') as cancelled,
        COALESCE(AVG(total_distance), 0) as avg_distance,
        COALESCE(AVG(deviation_score), 0) as avg_deviation
      FROM pools
    `);
        return result.rows[0];
    },
};

module.exports = PoolModel;
