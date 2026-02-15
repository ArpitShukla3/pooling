import React, { useState } from 'react';
import { api } from '../services/api';

export default function PricingBreakdown({ addToast }) {
    const [rideId, setRideId] = useState('');
    const [ride, setRide] = useState(null);
    const [loading, setLoading] = useState(false);

    const handleLookup = async (e) => {
        e.preventDefault();
        if (!rideId) return;
        setLoading(true);
        try {
            const res = await api.getRide(rideId);
            setRide(res.data);
        } catch (err) {
            addToast(err.message, 'error');
            setRide(null);
        } finally {
            setLoading(false);
        }
    };

    const breakdown = ride?.price_breakdown;

    return (
        <div>
            <div className="section-header">
                <div>
                    <h1 className="section-title">💰 Pricing Breakdown</h1>
                    <p className="section-subtitle">View detailed fare breakdown for any ride</p>
                </div>
            </div>

            <div className="card" style={{ marginBottom: '1.5rem' }}>
                <form onSubmit={handleLookup} style={{ display: 'flex', gap: '12px', alignItems: 'flex-end' }}>
                    <div className="form-group" style={{ flex: 1 }}>
                        <label className="form-label">Ride ID</label>
                        <input className="form-input" type="number" value={rideId} onChange={(e) => setRideId(e.target.value)} placeholder="Enter ride ID" />
                    </div>
                    <button className="btn btn-primary" type="submit" disabled={loading} style={{ height: 42 }}>
                        {loading ? <span className="spinner"></span> : '🔍 Look Up'}
                    </button>
                </form>
            </div>

            {ride && (
                <>
                    <div className="metrics-grid">
                        <div className="metric-card">
                            <div className="metric-value">#{ride.id}</div>
                            <div className="metric-label">Ride ID</div>
                        </div>
                        <div className="metric-card">
                            <div className="metric-value" style={{ fontSize: '1.3rem' }}>{ride.passenger_name}</div>
                            <div className="metric-label">Passenger</div>
                        </div>
                        <div className="metric-card">
                            <div className="metric-value">
                                <span className={`tag tag-${ride.status}`} style={{ fontSize: '0.9rem' }}>{ride.status}</span>
                            </div>
                            <div className="metric-label">Status</div>
                        </div>
                        <div className="metric-card">
                            <div className="metric-value">₹{ride.price ? Number(ride.price).toFixed(2) : '—'}</div>
                            <div className="metric-label">Total Price</div>
                        </div>
                    </div>

                    {breakdown && (
                        <div className="price-breakdown">
                            <div className="price-row">
                                <span className="price-label">Base Fare</span>
                                <span className="price-value">₹{breakdown.baseFare}</span>
                            </div>
                            <div className="price-row">
                                <span className="price-label">Distance ({breakdown.distance} km)</span>
                                <span className="price-value">₹{breakdown.distanceFare}</span>
                            </div>
                            <div className="price-row">
                                <span className="price-label">Luggage Fee</span>
                                <span className="price-value">₹{breakdown.luggageFee}</span>
                            </div>
                            {breakdown.surgeMultiplier > 1 && (
                                <div className="price-row">
                                    <span className="price-label">⚡ Surge ({breakdown.surgeMultiplier}x)</span>
                                    <span className="price-value surge">+₹{breakdown.surgeFee}</span>
                                </div>
                            )}
                            <div className="price-row">
                                <span className="price-label">Pool Size</span>
                                <span className="price-value">{breakdown.poolSize} passenger(s)</span>
                            </div>
                            <div className="price-row">
                                <span className="price-label">🎫 Pooling Discount</span>
                                <span className="price-value discount">−₹{breakdown.poolingDiscount}</span>
                            </div>
                            <div className="price-row total">
                                <span className="price-label">Total</span>
                                <span className="price-value">₹{breakdown.total}</span>
                            </div>
                        </div>
                    )}

                    {ride.pool && (
                        <div className="card" style={{ marginTop: '1.5rem' }}>
                            <div className="card-header">
                                <span className="card-title">Pool Details</span>
                                <span className={`tag tag-${ride.pool.status}`}>{ride.pool.status}</span>
                            </div>
                            <div className="pool-meta">
                                <div className="pool-meta-item">Pool ID: <strong>#{ride.pool.id}</strong></div>
                                <div className="pool-meta-item">Cab: <strong>{ride.pool.plate_number || 'N/A'}</strong></div>
                                <div className="pool-meta-item">Total Distance: <strong>{ride.pool.total_distance} km</strong></div>
                                <div className="pool-meta-item">Deviation: <strong>{(ride.pool.deviation_score * 100).toFixed(1)}%</strong></div>
                            </div>

                            {ride.pool.route_order && ride.pool.route_order.length > 0 && (
                                <div className="route-steps">
                                    {ride.pool.route_order.map((step, i) => (
                                        <React.Fragment key={i}>
                                            <div className={`route-step ${step.type}`}>
                                                {step.type === 'pickup' ? '📍' : '🏁'} {step.passenger}
                                            </div>
                                            {i < ride.pool.route_order.length - 1 && <span className="route-arrow">→</span>}
                                        </React.Fragment>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </>
            )}

            {!ride && !loading && (
                <div className="empty-state">
                    <div className="empty-state-icon">🧾</div>
                    <p>Enter a ride ID to view its pricing breakdown</p>
                </div>
            )}
        </div>
    );
}
