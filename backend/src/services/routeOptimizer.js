const { haversineDistance, buildDistanceMatrix, nearestNeighborTSP, computeRouteDistance } = require('../utils/geo');

/**
 * Route Optimizer
 *
 * Computes optimal route ordering for a pool of passengers using
 * nearest-neighbor TSP approximation.
 *
 * Algorithm:
 *   1. Build all waypoints (pickups then drops)
 *   2. Build distance matrix (Haversine)
 *   3. Run nearest-neighbor from first pickup
 *   4. Compute total distance and deviation score
 *
 * Time Complexity: O(n²) for n waypoints
 * Space Complexity: O(n²) for distance matrix
 */

class RouteOptimizer {
    /**
     * Optimize route for a pool of rides
     * @param {Array<Object>} rides - rides with pickup_lat, pickup_lng, drop_lat, drop_lng, passenger_name
     * @returns {{ routeOrder: Array, totalDistance: number, deviationScore: number }}
     */
    static optimize(rides) {
        if (!rides || rides.length === 0) {
            return { routeOrder: [], totalDistance: 0, deviationScore: 0 };
        }

        if (rides.length === 1) {
            const ride = rides[0];
            const directDistance = haversineDistance(
                ride.pickup_lat, ride.pickup_lng, ride.drop_lat, ride.drop_lng
            );
            return {
                routeOrder: [
                    { type: 'pickup', rideId: ride.id, passenger: ride.passenger_name, lat: ride.pickup_lat, lng: ride.pickup_lng },
                    { type: 'drop', rideId: ride.id, passenger: ride.passenger_name, lat: ride.drop_lat, lng: ride.drop_lng },
                ],
                totalDistance: Math.round(directDistance * 100) / 100,
                deviationScore: 0,
            };
        }

        // Build waypoints: all pickups first, then all drops
        const waypoints = [];
        for (const ride of rides) {
            waypoints.push({
                type: 'pickup',
                rideId: ride.id,
                passenger: ride.passenger_name,
                lat: parseFloat(ride.pickup_lat),
                lng: parseFloat(ride.pickup_lng),
            });
        }
        for (const ride of rides) {
            waypoints.push({
                type: 'drop',
                rideId: ride.id,
                passenger: ride.passenger_name,
                lat: parseFloat(ride.drop_lat),
                lng: parseFloat(ride.drop_lng),
            });
        }

        // Build distance matrix
        const points = waypoints.map(wp => ({ lat: wp.lat, lng: wp.lng }));
        const distMatrix = buildDistanceMatrix(points);

        // Run nearest-neighbor TSP
        const { order, totalDistance } = nearestNeighborTSP(distMatrix);

        // Ensure all pickups come before their respective drops
        const orderedWaypoints = this._enforcePickupBeforeDrop(order.map(i => waypoints[i]));

        // Compute actual total distance from the final ordering
        const finalDistance = this._computeOrderedDistance(orderedWaypoints);

        // Compute deviation: how much longer than sum of direct routes
        const directSum = rides.reduce((sum, ride) => {
            return sum + haversineDistance(ride.pickup_lat, ride.pickup_lng, ride.drop_lat, ride.drop_lng);
        }, 0);

        const deviationScore = directSum > 0
            ? Math.round(((finalDistance - directSum) / directSum) * 100) / 100
            : 0;

        return {
            routeOrder: orderedWaypoints,
            totalDistance: Math.round(finalDistance * 100) / 100,
            deviationScore: Math.max(0, deviationScore),
        };
    }

    /**
     * Ensure all pickups appear before their corresponding drops
     * Uses a greedy fix: if a drop appears before its pickup, swap them
     */
    static _enforcePickupBeforeDrop(waypoints) {
        const result = [...waypoints];
        const pickupIndices = new Map(); // rideId -> index of pickup

        for (let i = 0; i < result.length; i++) {
            if (result[i].type === 'pickup') {
                pickupIndices.set(result[i].rideId, i);
            } else if (result[i].type === 'drop') {
                const pickupIdx = pickupIndices.get(result[i].rideId);
                if (pickupIdx === undefined || pickupIdx > i) {
                    // Pickup hasn't appeared yet — move pickup to just before this drop
                    const pickupWpIdx = result.findIndex(
                        (wp, j) => j > i && wp.type === 'pickup' && wp.rideId === result[i].rideId
                    );
                    if (pickupWpIdx !== -1) {
                        const [pickupWp] = result.splice(pickupWpIdx, 1);
                        result.splice(i, 0, pickupWp);
                        pickupIndices.set(result[i].rideId, i);
                        i++; // skip the pickup we just inserted
                    }
                }
            }
        }

        return result;
    }

    /**
     * Compute total distance following the waypoint order
     */
    static _computeOrderedDistance(waypoints) {
        let total = 0;
        for (let i = 1; i < waypoints.length; i++) {
            total += haversineDistance(
                waypoints[i - 1].lat, waypoints[i - 1].lng,
                waypoints[i].lat, waypoints[i].lng
            );
        }
        return total;
    }

    /**
     * Check if adding a ride would exceed any passenger's detour tolerance
     * @param {Array<Object>} existingRides - currently pooled rides
     * @param {Object} newRide - ride to add
     * @returns {{ withinTolerance: boolean, maxDetourKm: number }}
     */
    static checkDetourTolerance(existingRides, newRide) {
        const allRides = [...existingRides, newRide];
        const { routeOrder, totalDistance } = this.optimize(allRides);

        // For each ride, compute the detour (pooled distance - direct distance)
        for (const ride of allRides) {
            const directDistance = haversineDistance(
                ride.pickup_lat, ride.pickup_lng, ride.drop_lat, ride.drop_lng
            );

            // Estimate ride's portion of pooled route
            // Approximation: ride's detour ≈ (totalPooledDistance / numRides) vs directDistance
            const ridePooledDistance = totalDistance / allRides.length;
            const detourKm = Math.max(0, ridePooledDistance - directDistance);
            const tolerance = parseFloat(ride.detour_tolerance_km);

            if (detourKm > tolerance) {
                return { withinTolerance: false, maxDetourKm: detourKm };
            }
        }

        return { withinTolerance: true, maxDetourKm: 0 };
    }
}

module.exports = RouteOptimizer;
