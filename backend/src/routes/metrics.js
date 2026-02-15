const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const adminController = require('../controllers/adminController');

/**
 * @route GET /metrics
 * @desc Get system metrics
 */
router.get('/', asyncHandler(adminController.getMetrics));

module.exports = router;
