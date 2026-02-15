const API_BASE = 'http://localhost:3001';

async function request(url, options = {}) {
    const res = await fetch(`${API_BASE}${url}`, {
        headers: { 'Content-Type': 'application/json', ...options.headers },
        ...options,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'API request failed');
    return data;
}

export const api = {
    // Passengers
    createPassenger: (body) => request('/passengers', { method: 'POST', body: JSON.stringify(body) }),
    getPassenger: (id) => request(`/passengers/${id}`),
    cancelPassenger: (id) => request(`/passengers/${id}`, { method: 'DELETE' }),

    // Rides
    requestRide: (body) => request('/rides/request', { method: 'POST', body: JSON.stringify(body) }),
    getRide: (id) => request(`/rides/${id}`),
    cancelRide: (rideId) => request('/rides/cancel', { method: 'POST', body: JSON.stringify({ ride_id: rideId }) }),
    getAvailablePools: () => request('/rides/available-pools'),

    // Pools
    computePools: () => request('/pool/compute', { method: 'POST' }),
    getPool: (id) => request(`/pool/${id}`),

    // Admin
    bulkSimulate: (count) => request('/simulate/bulk-requests', { method: 'POST', body: JSON.stringify({ count }) }),
    getMetrics: () => request('/metrics'),
};
