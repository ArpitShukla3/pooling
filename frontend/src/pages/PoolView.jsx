import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import socket from '../services/socket';

export default function PoolView({ addToast }) {
    const [pools, setPools] = useState([]);
    const [loading, setLoading] = useState(false);
    const [computing, setComputing] = useState(false);

    const fetchPools = useCallback(async () => {
        setLoading(true);
        try {
            const res = await api.getAvailablePools();
            setPools(res.data || []);
        } catch (err) {
            addToast(err.message, 'error');
        } finally {
            setLoading(false);
        }
    }, [addToast]);

    useEffect(() => {
        fetchPools();

        // Real-time updates
        const onPoolUpdated = (data) => {
            addToast(`Pool updated: ${data.ridesAssigned} rides assigned`, 'info');
            fetchPools();
        };

        const onRideAssigned = (data) => {
            addToast(`${data.passenger} assigned to Pool #${data.poolId} — ₹${data.price}`, 'success');
            fetchPools();
        };

        const onRideCancelled = (data) => {
            addToast(`Ride #${data.rideId} cancelled (${data.passenger})`, 'info');
            fetchPools();
        };

        socket.on('pool:updated', onPoolUpdated);
        socket.on('ride:assigned', onRideAssigned);
        socket.on('ride:cancelled', onRideCancelled);

        return () => {
            socket.off('pool:updated', onPoolUpdated);
            socket.off('ride:assigned', onRideAssigned);
            socket.off('ride:cancelled', onRideCancelled);
        };
    }, [fetchPools, addToast]);

    const handleCompute = async () => {
        setComputing(true);
        try {
            const res = await api.computePools();
            addToast(res.message, 'success');
            fetchPools();
        } catch (err) {
            addToast(err.message, 'error');
        } finally {
            setComputing(false);
        }
    };

    const handleCancelRide = async (rideId) => {
        try {
            await api.cancelRide(rideId);
            addToast(`Ride #${rideId} cancelled`, 'info');
            fetchPools();
        } catch (err) {
            addToast(err.message, 'error');
        }
    };

    return (
        <div>
            <div className="section-header">
                <div>
                    <h1 className="section-title">🔄 Live Pool Assignments</h1>
                    <p className="section-subtitle">Real-time view of active ride pools</p>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                    <button className="btn btn-primary" onClick={handleCompute} disabled={computing}>
                        {computing ? <><span className="spinner"></span> Computing...</> : '⚡ Compute Pools'}
                    </button>
                    <button className="btn btn-secondary" onClick={fetchPools} disabled={loading}>
                        🔄 Refresh
                    </button>
                </div>
            </div>

            {loading && pools.length === 0 ? (
                <div className="loading-overlay"><span className="spinner"></span> Loading pools...</div>
            ) : pools.length === 0 ? (
                <div className="empty-state">
                    <div className="empty-state-icon">📭</div>
                    <p>No active pools. Request rides and compute pools to see them here.</p>
                </div>
            ) : (
                pools.map((pool) => (
                    <div className="pool-card" key={pool.id}>
                        <div className="pool-header">
                            <div>
                                <span className="pool-id">Pool #{pool.id}</span>
                                <span className="pool-cab" style={{ marginLeft: '12px' }}>🚕 {pool.plate_number || 'Unassigned'}</span>
                            </div>
                            <span className={`tag tag-${pool.status}`}>{pool.status}</span>
                        </div>

                        <div className="pool-meta">
                            <div className="pool-meta-item">Seats: <strong>{pool.seats_used}/{pool.seat_capacity}</strong></div>
                            <div className="pool-meta-item">Luggage: <strong>{pool.luggage_used}/{pool.luggage_capacity}</strong></div>
                            <div className="pool-meta-item">Avail Seats: <strong>{pool.available_seats}</strong></div>
                            <div className="pool-meta-item">Avail Luggage: <strong>{pool.available_luggage}</strong></div>
                        </div>

                        {pool.rides && pool.rides.length > 0 && (
                            <div className="table-wrap">
                                <table className="table">
                                    <thead>
                                        <tr>
                                            <th>Ride ID</th>
                                            <th>Passenger</th>
                                            <th>Status</th>
                                            <th>Price</th>
                                            <th>Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {pool.rides.map((ride) => (
                                            <tr key={ride.id}>
                                                <td>#{ride.id}</td>
                                                <td>{ride.passenger}</td>
                                                <td><span className={`tag tag-${ride.status}`}>{ride.status}</span></td>
                                                <td style={{ fontWeight: 600 }}>₹{ride.price ? Number(ride.price).toFixed(2) : '—'}</td>
                                                <td>
                                                    {ride.status !== 'cancelled' && ride.status !== 'completed' && (
                                                        <button className="btn btn-danger btn-sm" onClick={() => handleCancelRide(ride.id)}>
                                                            ✕ Cancel
                                                        </button>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                ))
            )}
        </div>
    );
}
