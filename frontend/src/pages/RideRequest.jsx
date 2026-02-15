import React, { useState } from 'react';
import { api } from '../services/api';

const defaultForm = {
    name: '',
    phone: '',
    pickup_lat: '12.9716',
    pickup_lng: '77.5946',
    drop_lat: '13.1989',
    drop_lng: '77.7068',
    luggage_units: '1',
    seat_count: '1',
    detour_tolerance_km: '5',
};

export default function RideRequest({ addToast }) {
    const [form, setForm] = useState(defaultForm);
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState(null);

    const handleChange = (e) => {
        setForm({ ...form, [e.target.name]: e.target.value });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        try {
            // Step 1: Create passenger
            const passengerRes = await api.createPassenger({
                name: form.name,
                phone: form.phone,
                pickup_lat: parseFloat(form.pickup_lat),
                pickup_lng: parseFloat(form.pickup_lng),
                drop_lat: parseFloat(form.drop_lat),
                drop_lng: parseFloat(form.drop_lng),
                luggage_units: parseInt(form.luggage_units, 10),
                seat_count: parseInt(form.seat_count, 10),
                detour_tolerance_km: parseFloat(form.detour_tolerance_km),
            });

            // Step 2: Request ride
            const rideRes = await api.requestRide({
                passenger_id: passengerRes.data.id,
            });

            setResult(rideRes);
            addToast('Ride requested successfully! Pooling will be computed.', 'success');
            setForm(defaultForm);
        } catch (err) {
            addToast(err.message, 'error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div>
            <div className="section-header">
                <div>
                    <h1 className="section-title">🛫 Request a Ride</h1>
                    <p className="section-subtitle">Enter your details to request an airport ride</p>
                </div>
            </div>

            <div className="card">
                <div className="card-header">
                    <span className="card-title">Passenger Details</span>
                    <span className="card-icon">✈️</span>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="form-grid">
                        <div className="form-group">
                            <label className="form-label">Name *</label>
                            <input className="form-input" name="name" value={form.name} onChange={handleChange} placeholder="Your name" required />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Phone</label>
                            <input className="form-input" name="phone" value={form.phone} onChange={handleChange} placeholder="+91-9000000000" />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Pickup Latitude *</label>
                            <input className="form-input" name="pickup_lat" type="number" step="any" value={form.pickup_lat} onChange={handleChange} required />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Pickup Longitude *</label>
                            <input className="form-input" name="pickup_lng" type="number" step="any" value={form.pickup_lng} onChange={handleChange} required />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Drop Latitude *</label>
                            <input className="form-input" name="drop_lat" type="number" step="any" value={form.drop_lat} onChange={handleChange} required />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Drop Longitude *</label>
                            <input className="form-input" name="drop_lng" type="number" step="any" value={form.drop_lng} onChange={handleChange} required />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Luggage Units</label>
                            <input className="form-input" name="luggage_units" type="number" min="0" max="6" value={form.luggage_units} onChange={handleChange} />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Seats Needed</label>
                            <input className="form-input" name="seat_count" type="number" min="1" max="4" value={form.seat_count} onChange={handleChange} />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Max Detour (km)</label>
                            <input className="form-input" name="detour_tolerance_km" type="number" step="0.1" min="1" value={form.detour_tolerance_km} onChange={handleChange} />
                        </div>
                    </div>

                    <div style={{ marginTop: '1.5rem', display: 'flex', gap: '12px', alignItems: 'center' }}>
                        <button className="btn btn-primary" type="submit" disabled={loading}>
                            {loading ? <><span className="spinner"></span> Requesting...</> : '🚕 Request Ride'}
                        </button>
                    </div>
                </form>
            </div>

            {result && (
                <div className="card" style={{ marginTop: '1rem' }}>
                    <div className="card-header">
                        <span className="card-title">✅ Ride Created</span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                        <div><span className="form-label">Ride ID</span><p style={{ fontWeight: 600 }}>{result.data.id}</p></div>
                        <div><span className="form-label">Status</span><p><span className={`tag tag-${result.data.status}`}>{result.data.status}</span></p></div>
                        <div style={{ gridColumn: 'span 2' }}><span className="form-label">Message</span><p style={{ color: 'var(--text-secondary)' }}>{result.message}</p></div>
                    </div>
                </div>
            )}
        </div>
    );
}
