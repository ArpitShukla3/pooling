const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const poolController = require('../controllers/poolController');

/**
 * @route POST /pool/compute
 * @desc Trigger pooling computation
 */
router.post('/compute', asyncHandler(poolController.compute));

/**
 * @route GET /pool/:id
 * @desc Get pool details with rides
 */
router.get('/:id', asyncHandler(poolController.getById));

module.exports = router;
