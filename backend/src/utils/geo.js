/**
 * Haversine distance between two geo points in kilometers
 * @param {number} lat1
 * @param {number} lng1
 * @param {number} lat2
 * @param {number} lng2
 * @returns {number} distance in km
 */
function haversineDistance(lat1, lng1, lat2, lng2) {
    const R = 6371; // Earth's radius in km
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
        Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

function toRad(deg) {
    return deg * (Math.PI / 180);
}

/**
 * Build a distance matrix for a set of points
 * @param {Array<{lat: number, lng: number}>} points
 * @returns {Array<Array<number>>} NxN distance matrix
 */
function buildDistanceMatrix(points) {
    const n = points.length;
    const matrix = Array.from({ length: n }, () => new Array(n).fill(0));
    for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
            const dist = haversineDistance(
                points[i].lat, points[i].lng,
                points[j].lat, points[j].lng
            );
            matrix[i][j] = dist;
            matrix[j][i] = dist;
        }
    }
    return matrix;
}

/**
 * Nearest-neighbor TSP approximation
 * Returns ordered indices for visiting all points starting from index 0
 * Time: O(n²), Space: O(n)
 *
 * @param {Array<Array<number>>} distMatrix - NxN distance matrix
 * @returns {{ order: number[], totalDistance: number }}
 */
function nearestNeighborTSP(distMatrix) {
    const n = distMatrix.length;
    if (n <= 1) return { order: [0], totalDistance: 0 };

    const visited = new Set([0]);
    const order = [0];
    let totalDistance = 0;
    let current = 0;

    while (visited.size < n) {
        let nearest = -1;
        let nearestDist = Infinity;

        for (let j = 0; j < n; j++) {
            if (!visited.has(j) && distMatrix[current][j] < nearestDist) {
                nearestDist = distMatrix[current][j];
                nearest = j;
            }
        }

        if (nearest !== -1) {
            visited.add(nearest);
            order.push(nearest);
            totalDistance += nearestDist;
            current = nearest;
        }
    }

    return { order, totalDistance };
}

/**
 * Compute total route distance for a given order of points
 * @param {Array<{lat: number, lng: number}>} points
 * @param {number[]} order - indices
 * @returns {number} total distance in km
 */
function computeRouteDistance(points, order) {
    let total = 0;
    for (let i = 1; i < order.length; i++) {
        const a = points[order[i - 1]];
        const b = points[order[i]];
        total += haversineDistance(a.lat, a.lng, b.lat, b.lng);
    }
    return total;
}

module.exports = {
    haversineDistance,
    buildDistanceMatrix,
    nearestNeighborTSP,
    computeRouteDistance,
};
