const express = require('express');
const router = express.Router();
const asyncHandler = require('../middleware/asyncHandler');
const adminController = require('../controllers/adminController');

/**
 * @route POST /simulate/bulk-requests
 * @desc Generate bulk ride requests for testing
 */
router.post('/bulk-requests', asyncHandler(adminController.bulkSimulate));

module.exports = router;
