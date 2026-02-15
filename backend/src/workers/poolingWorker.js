const { Worker, Queue } = require('bullmq');
const config = require('../config');
const PoolingEngine = require('../services/poolingEngine');

/**
 * BullMQ Pooling Worker
 *
 * Processes pooling jobs asynchronously.
 * Each job triggers a full pooling computation cycle.
 *
 * Features:
 *  - Automatic retries (3 attempts with exponential backoff)
 *  - Concurrency limit per worker (5 concurrent jobs)
 *  - Job deduplication via Redis lock in PoolingEngine
 */

let io = null;

function setIO(socketIO) {
    io = socketIO;
}

const worker = new Worker('pooling', async (job) => {
    console.log(`[PoolingWorker] Processing job ${job.id}: ${job.name}`);

    const engine = new PoolingEngine(io);
    const result = await engine.computePools();

    console.log(`[PoolingWorker] Job ${job.id} complete:`, result);
    return result;
}, {
    connection: { host: config.redis.host, port: config.redis.port },
    concurrency: 5,
    limiter: {
        max: 10,
        duration: 1000, // Max 10 jobs per second
    },
});

worker.on('completed', (job, result) => {
    console.log(`[PoolingWorker] Job ${job.id} completed:`, result);
});

worker.on('failed', (job, err) => {
    console.error(`[PoolingWorker] Job ${job?.id} failed:`, err.message);
});

worker.on('error', (err) => {
    console.error('[PoolingWorker] Worker error:', err.message);
});

module.exports = { worker, setIO };
