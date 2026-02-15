const { pool } = require('./pool');

/**
 * Seed the database with sample cabs and passengers for testing
 */
async function seed() {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // Seed cabs (10 cabs near airport area)
        const cabValues = [];
        for (let i = 1; i <= 10; i++) {
            cabValues.push(`('KA-${String(i).padStart(2, '0')}-${1000 + i}', 4, 6, 'available', ${12.96 + Math.random() * 0.04}, ${77.58 + Math.random() * 0.06})`);
        }
        await client.query(`
      INSERT INTO cabs (plate_number, seat_capacity, luggage_capacity, status, current_lat, current_lng)
      VALUES ${cabValues.join(',\n')}
      ON CONFLICT (plate_number) DO NOTHING;
    `);

        // Seed sample passengers (around Bangalore airport area)
        const terminals = [
            { lat: 13.1989, lng: 77.7068, name: 'Terminal 1' },
            { lat: 13.2000, lng: 77.7100, name: 'Terminal 2' },
        ];

        const passengerNames = [
            'Alice Johnson', 'Bob Smith', 'Charlie Brown', 'Diana Prince',
            'Eve Wilson', 'Frank Miller', 'Grace Lee', 'Henry Davis',
            'Iris Chen', 'Jack Thompson', 'Kate Anderson', 'Leo Martinez',
            'Mia Robinson', 'Noah Clark', 'Olivia Wright', 'Peter Hall'
        ];

        for (let i = 0; i < passengerNames.length; i++) {
            const terminal = terminals[i % 2];
            const pickupLat = 12.96 + Math.random() * 0.06;
            const pickupLng = 77.56 + Math.random() * 0.08;

            await client.query(`
        INSERT INTO passengers (name, phone, pickup_lat, pickup_lng, drop_lat, drop_lng, luggage_units, seat_count, detour_tolerance_km)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      `, [
                passengerNames[i],
                `+91-${9000000000 + i}`,
                pickupLat,
                pickupLng,
                terminal.lat,
                terminal.lng,
                1 + Math.floor(Math.random() * 3),
                1,
                3 + Math.random() * 7
            ]);
        }

        await client.query('COMMIT');
        console.log('Seed data inserted successfully');
        console.log('  - 10 cabs created');
        console.log(`  - ${passengerNames.length} passengers created`);
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Seeding failed:', err.message);
        throw err;
    } finally {
        client.release();
        await pool.end();
    }
}

seed().catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
});
