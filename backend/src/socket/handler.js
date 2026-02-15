/**
 * Socket.IO event handlers
 *
 * Events emitted by the server (Observer pattern):
 *  - pool:updated     → when pooling computation completes
 *  - ride:assigned    → when a ride is assigned to a pool
 *  - ride:cancelled   → when a ride is cancelled
 *  - price:updated    → when a ride's price changes
 *  - simulation:completed → when bulk simulation finishes
 *
 * Events listened from clients:
 *  - subscribe:pool   → subscribe to pool updates for a specific pool ID
 *  - subscribe:ride   → subscribe to ride updates for a specific ride ID
 */

function setupSocket(io) {
    io.on('connection', (socket) => {
        console.log(`[Socket] Client connected: ${socket.id}`);

        // Client can subscribe to specific pool updates
        socket.on('subscribe:pool', (poolId) => {
            socket.join(`pool:${poolId}`);
            console.log(`[Socket] ${socket.id} subscribed to pool:${poolId}`);
        });

        // Client can subscribe to specific ride updates
        socket.on('subscribe:ride', (rideId) => {
            socket.join(`ride:${rideId}`);
            console.log(`[Socket] ${socket.id} subscribed to ride:${rideId}`);
        });

        // Unsubscribe
        socket.on('unsubscribe:pool', (poolId) => {
            socket.leave(`pool:${poolId}`);
        });

        socket.on('unsubscribe:ride', (rideId) => {
            socket.leave(`ride:${rideId}`);
        });

        socket.on('disconnect', () => {
            console.log(`[Socket] Client disconnected: ${socket.id}`);
        });

        socket.on('error', (err) => {
            console.error(`[Socket] Error from ${socket.id}:`, err.message);
        });
    });

    console.log('[Socket] Socket.IO handlers initialized');
}

module.exports = setupSocket;
