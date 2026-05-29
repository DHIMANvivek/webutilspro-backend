const express = require('express');
const router = express.Router();
const FlociController = require('../controllers/floci.controller');

router.get('/status', FlociController.status.bind(FlociController));
router.get('/blueprint', FlociController.blueprint.bind(FlociController));
router.post('/sessions', FlociController.createSession.bind(FlociController));
router.get('/sessions/:sessionId', FlociController.getSession.bind(FlociController));
router.post('/terminal/command', FlociController.executeCommand.bind(FlociController));
router.post('/s3/buckets', FlociController.createBucket.bind(FlociController));
router.get('/s3/buckets', FlociController.listBuckets.bind(FlociController));
router.post('/replay-webhook', FlociController.replayWebhook.bind(FlociController));

module.exports = router;
