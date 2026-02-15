const config = require('../config');
const { haversineDistance } = require('../utils/geo');
const RideModel = require('../models/Ride');
const PoolModel = require('../models/Pool');
const CabModel = require('../models/Cab');
const RouteOptimizer = require('./routeOptimizer');
const PricingEngine = require('./pricingEngine');
const redis = require('../config/redis');

/**
 * Pooling Engine — Core algorithm for grouping passengers into shared cabs
 *
 * Algorithm: Greedy Insertion Pooling
 * ====================================
 * 1. Fetch all pending rides
 * 2. Fetch all forming pools with available capacity
 * 3. For each pending ride (sorted by creation time):
 *    a. Try to insert into each existing pool:
 *       - Check seat capacity: pool.seats_used + ride.seat_count <= cab.seat_capacity
 *       - Check luggage capacity: pool.luggage_used + ride.luggage_units <= cab.luggage_capacity
 *       - Check pickup proximity: pickup must be within pickupProximityKm of existing pool pickups
 *       - Check destination proximity: drops must be going to same terminal area
 *       - Check detour tolerance: route deviation must not exceed any passenger's tolerance
 *    b. If accepted into a pool → assign, update capacity, recompute route + prices
 *    c. If no pool fits → create a new pool with a new available cab
 * 4. Broadcast updates via Socket.IO
 *
 * Time Complexity: O(R × P × N)
 *   - R = number of pending rides
 *   - P = number of forming pools
 *   - N = max passengers per pool (typically 3-4)
 *   Practically O(R²) with small N.
 *
 * Space Complexity: O(R + P)
 */

class PoolingEngine {
    constructor(io) {
        this.io = io; // Socket.IO instance for realtime broadcasts
    }

    /**
     * Main pooling computation
     * @returns {{ poolsCreated: number, ridesAssigned: number, errors: string[] }}
     */
    async computePools() {
        const lockKey = 'lock:pooling:compute';
        const lockTTL = 30; // seconds

        // Acquire distributed lock
        const lockAcquired = await redis.set(lockKey, '1', 'EX', lockTTL, 'NX');
        if (!lockAcquired) {
            return { poolsCreated: 0, ridesAssigned: 0, errors: ['Pooling computation already in progress'] };
        }

        try {
            const pendingRides = await RideModel.findPending();
            if (pendingRides.length === 0) {
                return { poolsCreated: 0, ridesAssigned: 0, errors: [] };
            }

            const formingPools = await PoolModel.findForming();
            const availableCabs = await CabModel.findAvailable();

            // Compute surge multiplier
            const surgeMultiplier = PricingEngine.getSurgeMultiplier(
                pendingRides.length, availableCabs.length
            );

            let poolsCreated = 0;
            let ridesAssigned = 0;
            const errors = [];

            for (const ride of pendingRides) {
                let assigned = false;

                // Try existing pools
                for (const pool of formingPools) {
                    const canFit = await this._canFitInPool(pool, ride);
                    if (canFit) {
                        await this._assignRideToPool(ride, pool, surgeMultiplier);
                        ridesAssigned++;
                        assigned = true;

                        // Update pool in our local list
                        pool.seats_used += ride.seat_count;
                        pool.luggage_used += ride.luggage_units;
                        break;
                    }
                }

                // Create new pool if no existing pool fits
                if (!assigned) {
                    const cab = availableCabs.shift(); // Take next available cab (Factory pattern)
                    if (!cab) {
                        errors.push(`No available cab for ride ${ride.id}`);
                        continue;
                    }

                    const newPool = await this._createNewPool(cab, ride, surgeMultiplier);
                    if (newPool) {
                        formingPools.push({
                            ...newPool,
                            seat_capacity: cab.seat_capacity,
                            luggage_capacity: cab.luggage_capacity,
                        });
                        poolsCreated++;
                        ridesAssigned++;
                        await CabModel.assignToCab(cab.id);
                    }
                }
            }

            // Broadcast pool updates
            if (this.io) {
                this.io.emit('pool:updated', {
                    poolsCreated,
                    ridesAssigned,
                    timestamp: new Date().toISOString(),
                });
            }

            // Cache latest stats
            await redis.setex('cache:pooling:lastRun', 60, JSON.stringify({
                poolsCreated, ridesAssigned, timestamp: new Date().toISOString(),
            }));

            return { poolsCreated, ridesAssigned, errors };
        } finally {
            await redis.del(lockKey);
        }
    }

    /**
     * Check if a ride can fit into an existing pool
     */
    async _canFitInPool(pool, ride) {
        // Seat capacity check
        if (pool.seats_used + ride.seat_count > (pool.seat_capacity || config.pooling.maxSeatsPerCab)) {
            return false;
        }

        // Luggage capacity check
        if (pool.luggage_used + ride.luggage_units > (pool.luggage_capacity || config.pooling.maxLuggagePerCab)) {
            return false;
        }

        // Pickup proximity check
        const poolRides = await RideModel.findByPoolId(pool.id);
        if (poolRides.length > 0) {
            const anyClose = poolRides.some(pr => {
                const dist = haversineDistance(
                    parseFloat(pr.pickup_lat), parseFloat(pr.pickup_lng),
                    parseFloat(ride.pickup_lat), parseFloat(ride.pickup_lng)
                );
                return dist <= config.pooling.pickupProximityKm;
            });

            if (!anyClose) return false;

            // Destination proximity check (going to same terminal area)
            const anyDestClose = poolRides.some(pr => {
                const dist = haversineDistance(
                    parseFloat(pr.drop_lat), parseFloat(pr.drop_lng),
                    parseFloat(ride.drop_lat), parseFloat(ride.drop_lng)
                );
                return dist <= 2; // within 2km of each other's destination
            });

            if (!anyDestClose) return false;

            // Detour tolerance check
            const { withinTolerance } = RouteOptimizer.checkDetourTolerance(poolRides, ride);
            if (!withinTolerance) return false;
        }

        return true;
    }

    /**
     * Assign a ride to an existing pool
     */
    async _assignRideToPool(ride, pool, surgeMultiplier) {
        // Get all rides in the pool
        const poolRides = await RideModel.findByPoolId(pool.id);
        const allRides = [...poolRides, ride];
        const poolSize = allRides.length;

        // Compute price for this ride
        const priceBreakdown = PricingEngine.computePrice({
            pickupLat: ride.pickup_lat,
            pickupLng: ride.pickup_lng,
            dropLat: ride.drop_lat,
            dropLng: ride.drop_lng,
            luggageUnits: ride.luggage_units,
            seatCount: ride.seat_count,
            poolSize,
            surgeMultiplier,
        });

        // Assign ride to pool
        await RideModel.assignToPool(ride.id, pool.id, priceBreakdown.total, priceBreakdown);

        // Update pool capacity
        await PoolModel.updateCapacity(
            pool.id,
            pool.seats_used + ride.seat_count,
            pool.luggage_used + ride.luggage_units
        );

        // Recompute route
        const { routeOrder, totalDistance, deviationScore } = RouteOptimizer.optimize(allRides);
        await PoolModel.updateRoute(pool.id, routeOrder, totalDistance, deviationScore);

        // Recompute prices for existing rides in the pool (pooling discount changes)
        for (const existingRide of poolRides) {
            const updatedPrice = PricingEngine.computePrice({
                pickupLat: existingRide.pickup_lat,
                pickupLng: existingRide.pickup_lng,
                dropLat: existingRide.drop_lat,
                dropLng: existingRide.drop_lng,
                luggageUnits: existingRide.luggage_units,
                seatCount: existingRide.seat_count,
                poolSize,
                surgeMultiplier,
            });
            await RideModel.assignToPool(existingRide.id, pool.id, updatedPrice.total, updatedPrice);
        }

        // Broadcast ride assignment
        if (this.io) {
            this.io.emit('ride:assigned', {
                rideId: ride.id,
                poolId: pool.id,
                passenger: ride.passenger_name,
                price: priceBreakdown.total,
                poolSize,
            });
        }
    }

    /**
     * Create a new pool with a single ride
     */
    async _createNewPool(cab, ride, surgeMultiplier) {
        const pool = await PoolModel.create({
            cab_id: cab.id,
            seats_used: ride.seat_count,
            luggage_used: ride.luggage_units,
        });

        const priceBreakdown = PricingEngine.computePrice({
            pickupLat: ride.pickup_lat,
            pickupLng: ride.pickup_lng,
            dropLat: ride.drop_lat,
            dropLng: ride.drop_lng,
            luggageUnits: ride.luggage_units,
            seatCount: ride.seat_count,
            poolSize: 1,
            surgeMultiplier,
        });

        await RideModel.assignToPool(ride.id, pool.id, priceBreakdown.total, priceBreakdown);

        const { routeOrder, totalDistance, deviationScore } = RouteOptimizer.optimize([ride]);
        await PoolModel.updateRoute(pool.id, routeOrder, totalDistance, deviationScore);

        if (this.io) {
            this.io.emit('ride:assigned', {
                rideId: ride.id,
                poolId: pool.id,
                passenger: ride.passenger_name,
                price: priceBreakdown.total,
                poolSize: 1,
            });
        }

        return pool;
    }
}

module.exports = PoolingEngine;
