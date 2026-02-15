const { query } = require('../db/pool');

const CabModel = {
    async create({ plate_number, seat_capacity, luggage_capacity, current_lat, current_lng }) {
        const result = await query(
            `INSERT INTO cabs (plate_number, seat_capacity, luggage_capacity, current_lat, current_lng)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
            [plate_number, seat_capacity || 4, luggage_capacity || 6, current_lat, current_lng]
        );
        return result.rows[0];
    },

    async findById(id) {
        const result = await query('SELECT * FROM cabs WHERE id = $1', [id]);
        return result.rows[0] || null;
    },

    async findAvailable() {
        const result = await query(
            `SELECT * FROM cabs WHERE status = 'available' ORDER BY id ASC`
        );
        return result.rows;
    },

    async assignToCab(cabId) {
        const result = await query(
            `UPDATE cabs SET status = 'assigned' WHERE id = $1 AND status = 'available' RETURNING *`,
            [cabId]
        );
        return result.rows[0] || null;
    },

    async releaseCab(cabId) {
        const result = await query(
            `UPDATE cabs SET status = 'available' WHERE id = $1 RETURNING *`,
            [cabId]
        );
        return result.rows[0] || null;
    },

    async getStats() {
        const result = await query(`
      SELECT
        COUNT(*) as total_cabs,
        COUNT(*) FILTER (WHERE status = 'available') as available,
        COUNT(*) FILTER (WHERE status = 'assigned') as assigned,
        COUNT(*) FILTER (WHERE status = 'offline') as offline
      FROM cabs
    `);
        return result.rows[0];
    },
};

module.exports = CabModel;
