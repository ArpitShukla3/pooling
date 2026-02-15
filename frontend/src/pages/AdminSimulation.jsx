import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import socket from '../services/socket';

export default function AdminSimulation({ addToast }) {
    const [count, setCount] = useState(10);
    const [simulating, setSimulating] = useState(false);
    const [computing, setComputing] = useState(false);
    const [metrics, setMetrics] = useState(null);
    const [loadingMetrics, setLoadingMetrics] = useState(false);
    const [simResult, setSimResult] = useState(null);

    const fetchMetrics = useCallback(async () => {
        setLoadingMetrics(true);
        try {
            const res = await api.getMetrics();
            setMetrics(res.data);
        } catch (err) {
            // silently fail — backend may not be up
        } finally {
            setLoadingMetrics(false);
        }
    }, []);

    useEffect(() => {
        fetchMetrics();
        const interval = setInterval(fetchMetrics, 5000);

        socket.on('simulation:completed', (data) => {
            addToast(`Simulation done: ${data.successful}/${data.count} rides created`, 'info');
            fetchMetrics();
        });

        return () => {
            clearInterval(interval);
            socket.off('simulation:completed');
        };
    }, [fetchMetrics, addToast]);

    const handleSimulate = async () => {
        setSimulating(true);
        try {
            const res = await api.bulkSimulate(count);
            setSimResult(res.data);
            addToast(`Created ${res.data.created} ride requests`, 'success');
            fetchMetrics();
        } catch (err) {
            addToast(err.message, 'error');
        } finally {
            setSimulating(false);
        }
    };

    const handleCompute = async () => {
        setComputing(true);
        try {
            const res = await api.computePools();
            addToast(res.message, 'success');
            fetchMetrics();
        } catch (err) {
            addToast(err.message, 'error');
        } finally {
            setComputing(false);
        }
    };

    const rides = metrics?.rides;
    const pools = metrics?.pools;
    const cabs = metrics?.cabs;

    return (
        <div>
            <div className="section-header">
                <div>
                    <h1 className="section-title">🎛️ Admin Simulation</h1>
                    <p className="section-subtitle">Load testing and system monitoring</p>
                </div>
                <button className="btn btn-secondary" onClick={fetchMetrics} disabled={loadingMetrics}>
                    🔄 Refresh Metrics
                </button>
            </div>

            {/* Simulation Controls */}
            <div className="card" style={{ marginBottom: '1.5rem' }}>
                <div className="card-header">
                    <span className="card-title">🚀 Bulk Simulation</span>
                </div>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                    <div className="form-group">
                        <label className="form-label">Number of Rides</label>
                        <input className="form-input" type="number" min="1" max="100" value={count} onChange={(e) => setCount(parseInt(e.target.value, 10) || 10)} style={{ width: 120 }} />
                    </div>
                    <button className="btn btn-primary" onClick={handleSimulate} disabled={simulating}>
                        {simulating ? <><span className="spinner"></span> Generating...</> : '⚡ Generate Rides'}
                    </button>
                    <button className="btn btn-primary" onClick={handleCompute} disabled={computing} style={{ background: 'linear-gradient(135deg, #10b981, #06b6d4)' }}>
                        {computing ? <><span className="spinner"></span> Computing...</> : '🔄 Compute Pools'}
                    </button>
                </div>

                {simResult && (
                    <div style={{ marginTop: '1rem', padding: '12px', background: 'var(--bg-input)', borderRadius: 'var(--radius-sm)', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                        Created <strong style={{ color: 'var(--success)' }}>{simResult.created}</strong> out of {simResult.requested} ride requests
                    </div>
                )}
            </div>

            {/* Metrics Dashboard */}
            {metrics && (
                <>
                    <h2 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '1rem' }}>📊 System Metrics</h2>

                    <div className="metrics-grid">
                        <div className="metric-card">
                            <div className="metric-value">{rides?.total_rides || 0}</div>
                            <div className="metric-label">Total Rides</div>
                        </div>
                        <div className="metric-card">
                            <div className="metric-value">{rides?.pending || 0}</div>
                            <div className="metric-label">Pending</div>
                        </div>
                        <div className="metric-card">
                            <div className="metric-value">{rides?.pooled || 0}</div>
                            <div className="metric-label">Pooled</div>
                        </div>
                        <div className="metric-card">
                            <div className="metric-value">{rides?.cancelled || 0}</div>
                            <div className="metric-label">Cancelled</div>
                        </div>
                        <div className="metric-card">
                            <div className="metric-value">₹{rides?.avg_price ? Number(rides.avg_price).toFixed(0) : '0'}</div>
                            <div className="metric-label">Avg Price</div>
                        </div>
                    </div>

                    <div className="metrics-grid">
                        <div className="metric-card">
                            <div className="metric-value">{pools?.total_pools || 0}</div>
                            <div className="metric-label">Total Pools</div>
                        </div>
                        <div className="metric-card">
                            <div className="metric-value">{pools?.forming || 0}</div>
                            <div className="metric-label">Forming</div>
                        </div>
                        <div className="metric-card">
                            <div className="metric-value">{pools?.confirmed || 0}</div>
                            <div className="metric-label">Confirmed</div>
                        </div>
                        <div className="metric-card">
                            <div className="metric-value">{Number(pools?.avg_distance || 0).toFixed(1)} km</div>
                            <div className="metric-label">Avg Pool Distance</div>
                        </div>
                    </div>

                    <div className="metrics-grid">
                        <div className="metric-card">
                            <div className="metric-value">{cabs?.total_cabs || 0}</div>
                            <div className="metric-label">Total Cabs</div>
                        </div>
                        <div className="metric-card">
                            <div className="metric-value">{cabs?.available || 0}</div>
                            <div className="metric-label">Available</div>
                        </div>
                        <div className="metric-card">
                            <div className="metric-value">{cabs?.assigned || 0}</div>
                            <div className="metric-label">Assigned</div>
                        </div>
                        <div className="metric-card">
                            <div className="metric-value">{metrics.redis?.memoryUsed || '—'}</div>
                            <div className="metric-label">Redis Memory</div>
                        </div>
                    </div>

                    {/* Server Info */}
                    <div className="card" style={{ marginTop: '1rem' }}>
                        <div className="card-header">
                            <span className="card-title">🖥️ Server Info</span>
                        </div>
                        <div className="pool-meta">
                            <div className="pool-meta-item">Uptime: <strong>{Math.round(metrics.server?.uptime || 0)}s</strong></div>
                            <div className="pool-meta-item">Node: <strong>{metrics.server?.nodeVersion}</strong></div>
                            <div className="pool-meta-item">Heap: <strong>{((metrics.server?.memoryUsage?.heapUsed || 0) / 1024 / 1024).toFixed(1)} MB</strong></div>
                            {metrics.lastPoolingRun && (
                                <div className="pool-meta-item">Last Pool Run: <strong>{new Date(metrics.lastPoolingRun.timestamp).toLocaleTimeString()}</strong></div>
                            )}
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
