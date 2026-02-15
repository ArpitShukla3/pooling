const express = require('express');
const http = require('http');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const { Server } = require('socket.io');
const swaggerUi = require('swagger-ui-express');

const config = require('./config');
const rateLimiter = require('./middleware/rateLimiter');
const setupSocket = require('./socket/handler');
const { setIO } = require('./workers/poolingWorker');

// Load Swagger spec
const swaggerDocument = require('./docs/swagger.json');

// Import routes
const passengerRoutes = require('./routes/passengers');
const rideRoutes = require('./routes/rides');
const poolRoutes = require('./routes/pools');
const simulateRoutes = require('./routes/simulate');
const metricsRoutes = require('./routes/metrics');

// ── Express App ──────────────────────────────────────────
const app = express();
const server = http.createServer(app);

// ── Socket.IO ────────────────────────────────────────────
const io = new Server(server, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST'],
    },
    transports: ['websocket', 'polling'],
});

// Make io accessible in controllers via req.app.get('io')
app.set('io', io);

// Share io with the BullMQ worker
setIO(io);

// Initialize socket handlers (Observer pattern)
setupSocket(io);

// ── Middleware ────────────────────────────────────────────
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '10mb' }));
app.use(morgan('dev'));
app.use(rateLimiter);

// ── API Routes ───────────────────────────────────────────
app.use('/passengers', passengerRoutes);
app.use('/rides', rideRoutes);
app.use('/pool', poolRoutes);
app.use('/simulate', simulateRoutes);
app.use('/metrics', metricsRoutes);

// ── Swagger Docs ─────────────────────────────────────────
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument, {
    customSiteTitle: 'Airport Ride Pooling API',
    customCss: '.swagger-ui .topbar { display: none }',
}));

// ── Health Check ─────────────────────────────────────────
app.get('/health', (req, res) => {
    res.json({ status: 'ok', uptime: process.uptime(), timestamp: new Date().toISOString() });
});

// ── Root ──────────────────────────────────────────────────
app.get('/', (req, res) => {
    res.json({
        name: 'Smart Airport Ride Pooling API',
        version: '1.0.0',
        docs: '/api-docs',
        health: '/health',
        endpoints: {
            passengers: '/passengers',
            rides: '/rides',
            pool: '/pool',
            simulate: '/simulate',
            metrics: '/metrics',
        },
    });
});

// ── Error Handler ────────────────────────────────────────
app.use((err, req, res, next) => {
    console.error('Unhandled error:', err);
    const statusCode = err.statusCode || 500;
    res.status(statusCode).json({
        error: err.message || 'Internal Server Error',
        ...(config.nodeEnv === 'development' && { stack: err.stack }),
    });
});

// ── 404 Handler ──────────────────────────────────────────
app.use((req, res) => {
    res.status(404).json({ error: 'Route not found', path: req.path });
});

// ── Start Server ─────────────────────────────────────────
server.listen(config.port, () => {
    console.log(`
╔══════════════════════════════════════════════╗
║  🚕 Airport Ride Pooling API                ║
║  Port:    ${config.port}                            ║
║  Env:     ${config.nodeEnv.padEnd(32)}║
║  Docs:    http://localhost:${config.port}/api-docs    ║
║  Health:  http://localhost:${config.port}/health      ║
╚══════════════════════════════════════════════╝
  `);
});

// ── Graceful Shutdown ────────────────────────────────────
const shutdown = async (signal) => {
    console.log(`\\n${signal} received. Shutting down gracefully...`);
    server.close(() => {
        console.log('HTTP server closed');
        process.exit(0);
    });

    // Force exit after 10 seconds
    setTimeout(() => {
        console.error('Forced shutdown after timeout');
        process.exit(1);
    }, 10000);
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

module.exports = { app, server, io };
