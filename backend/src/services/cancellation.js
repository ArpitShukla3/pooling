const RideModel = require('../models/Ride');
const PoolModel = require('../models/Pool');
const CabModel = require('../models/Cab');
const RouteOptimizer = require('./routeOptimizer');
const PricingEngine = require('./pricingEngine');

/**
 * Cancellation Service
 *
 * Handles ride cancellation with:
 *   1. Mark ride as cancelled
 *   2. Remove from pool
 *   3. Recompute pool route for remaining passengers
 *   4. Recompute prices for remaining passengers
 *   5. If pool becomes empty → cancel pool and release cab
 *   6. Broadcast updates via Socket.IO
 */

class CancellationService {
    constructor(io) {
        this.io = io;
    }

    /**
     * Cancel a ride by ride ID
     * @param {number} rideId
     * @returns {Object} cancellation result
     */
    async cancelRide(rideId) {
        const ride = await RideModel.findById(rideId);
        if (!ride) {
            throw new Error('Ride not found');
        }

        if (ride.status === 'cancelled') {
            return { message: 'Ride already cancelled', ride };
        }

        if (ride.status === 'completed') {
            throw new Error('Cannot cancel a completed ride');
        }

        // Cancel the ride
        await RideModel.updateStatus(rideId, 'cancelled');

        const poolId = ride.pool_id;
        let poolUpdate = null;

        if (poolId) {
            // Check if pool should be cancelled (empty)
            const isEmpty = await PoolModel.cancelIfEmpty(poolId);

            if (isEmpty) {
                // Release cab
                const pool = await PoolModel.findById(poolId);
                if (pool && pool.cab_id) {
                    await CabModel.releaseCab(pool.cab_id);
                }

                poolUpdate = { poolId, status: 'cancelled', message: 'Pool cancelled — no remaining passengers' };
            } else {
                // Recompute route and prices for remaining rides
                const remainingRides = await RideModel.findByPoolId(poolId);
                const pool = await PoolModel.findById(poolId);

                if (remainingRides.length > 0 && pool) {
                    // Recompute route
                    const { routeOrder, totalDistance, deviationScore } = RouteOptimizer.optimize(remainingRides);
                    await PoolModel.updateRoute(poolId, routeOrder, totalDistance, deviationScore);

                    // Update capacity
                    const totalSeats = remainingRides.reduce((sum, r) => sum + r.seat_count, 0);
                    const totalLuggage = remainingRides.reduce((sum, r) => sum + r.luggage_units, 0);
                    await PoolModel.updateCapacity(poolId, totalSeats, totalLuggage);

                    // Recompute prices (pooling discount may change)
                    const poolSize = remainingRides.length;
                    const availableCabs = await CabModel.findAvailable();
                    const surgeMultiplier = PricingEngine.getSurgeMultiplier(
                        remainingRides.length, availableCabs.length
                    );

                    for (const r of remainingRides) {
                        const updatedPrice = PricingEngine.computePrice({
                            pickupLat: r.pickup_lat,
                            pickupLng: r.pickup_lng,
                            dropLat: r.drop_lat,
                            dropLng: r.drop_lng,
                            luggageUnits: r.luggage_units,
                            seatCount: r.seat_count,
                            poolSize,
                            surgeMultiplier,
                        });
                        await RideModel.assignToPool(r.id, poolId, updatedPrice.total, updatedPrice);

                        // Notify each affected passenger
                        if (this.io) {
                            this.io.emit('price:updated', {
                                rideId: r.id,
                                poolId,
                                newPrice: updatedPrice.total,
                                priceBreakdown: updatedPrice,
                                poolSize,
                            });
                        }
                    }

                    poolUpdate = {
                        poolId,
                        status: 'recomputed',
                        remainingRides: remainingRides.length,
                        totalDistance,
                    };
                }
            }
        }

        // Broadcast cancellation
        if (this.io) {
            this.io.emit('ride:cancelled', {
                rideId,
                passengerId: ride.passenger_id,
                passenger: ride.passenger_name,
                poolId,
                poolUpdate,
            });
        }

        return {
            message: 'Ride cancelled successfully',
            rideId,
            poolUpdate,
        };
    }
}

module.exports = CancellationService;
