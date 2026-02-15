import React, { useState, useCallback } from 'react';
import RideRequest from './pages/RideRequest';
import PoolView from './pages/PoolView';
import PricingBreakdown from './pages/PricingBreakdown';
import AdminSimulation from './pages/AdminSimulation';

const pages = [
    { id: 'ride', label: '🛫 Request Ride', component: RideRequest },
    { id: 'pools', label: '🔄 Pool View', component: PoolView },
    { id: 'pricing', label: '💰 Pricing', component: PricingBreakdown },
    { id: 'admin', label: '🎛️ Admin', component: AdminSimulation },
];

export default function App() {
    const [activePage, setActivePage] = useState('ride');
    const [toasts, setToasts] = useState([]);

    const addToast = useCallback((message, type = 'info') => {
        const id = Date.now() + Math.random();
        setToasts((prev) => [...prev.slice(-4), { id, message, type }]);
        setTimeout(() => {
            setToasts((prev) => prev.filter((t) => t.id !== id));
        }, 4000);
    }, []);

    const ActiveComponent = pages.find((p) => p.id === activePage)?.component || RideRequest;

    return (
        <div className="app">
            {/* Header */}
            <header className="header">
                <div className="header-inner">
                    <div className="logo">
                        <span className="logo-icon">✈️</span>
                        Airport Ride Pooling
                    </div>

                    <nav className="nav">
                        {pages.map((page) => (
                            <button
                                key={page.id}
                                className={`nav-btn ${activePage === page.id ? 'active' : ''}`}
                                onClick={() => setActivePage(page.id)}
                            >
                                {page.label}
                            </button>
                        ))}
                    </nav>

                    <div className="status-badge">
                        <span className="status-dot"></span>
                        Live
                    </div>
                </div>
            </header>

            {/* Main Content */}
            <main className="main">
                <ActiveComponent addToast={addToast} />
            </main>

            {/* Toast Notifications */}
            <div className="toast-container">
                {toasts.map((toast) => (
                    <div key={toast.id} className={`toast ${toast.type}`}>
                        {toast.message}
                    </div>
                ))}
            </div>
        </div>
    );
}
