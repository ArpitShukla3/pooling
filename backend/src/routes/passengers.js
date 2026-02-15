const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const idempotency = require('../middleware/idempotency');
const passengerController = require('../controllers/passengerController');

/**
 * @route POST /passengers
 * @desc Create a new passenger
 */
router.post('/', idempotency, asyncHandler(passengerController.create));

/**
 * @route GET /passengers/:id
 * @desc Get passenger by ID
 */
router.get('/:id', asyncHandler(passengerController.getById));

/**
 * @route DELETE /passengers/:id
 * @desc Cancel / delete a passenger
 */
router.delete('/:id', asyncHandler(passengerController.cancel));

module.exports = router;
