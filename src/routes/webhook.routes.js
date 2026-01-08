const express = require('express');
const router = express.Router();
const WebhookController = require('../controllers/webhook.controller');

// Create a new bucket
router.post('/create', WebhookController.createBucket);

// Get requests for a bucket
router.get('/requests/:bucketId', WebhookController.getRequests);

// Clear requests
router.delete('/requests/:bucketId', WebhookController.clearRequests);

// Capture endpoint - used with any HTTP method
router.all('/receive/:bucketId', WebhookController.receiveWebhook);

module.exports = router;
