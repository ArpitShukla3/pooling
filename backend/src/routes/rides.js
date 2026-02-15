const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const idempotency = require('../middleware/idempotency');
const rideController = require('../controllers/rideController');

/**
 * @route POST /rides/request
 * @desc Request a new ride (queues pooling job)
 */
router.post('/request', idempotency, asyncHandler(rideController.requestRide));

/**
 * @route GET /rides/available-pools
 * @desc Get pools with available capacity
 */
router.get('/available-pools', asyncHandler(rideController.availablePools));

/**
 * @route GET /rides/:id
 * @desc Get ride details
 */
router.get('/:id', asyncHandler(rideController.getById));

/**
 * @route POST /rides/cancel
 * @desc Cancel a ride
 */
router.post('/cancel', asyncHandler(rideController.cancelRide));

module.exports = router;
