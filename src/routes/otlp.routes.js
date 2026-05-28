const express = require('express');
const router = express.Router();
const OtlpController = require('../controllers/otlp.controller');

const rawOtlpBody = express.raw({
    type: [
        'application/x-protobuf',
        'application/protobuf',
        'application/octet-stream'
    ],
    limit: '15mb'
});

router.post('/create', OtlpController.createBucket);
router.get('/captures/:bucketId', OtlpController.getCaptures);
router.delete('/captures/:bucketId', OtlpController.clearCaptures);
router.post('/close/:bucketId', OtlpController.closeBucket);

router.post('/receive/:bucketId', rawOtlpBody, OtlpController.receive);
router.post('/receive/:bucketId/v1/traces', rawOtlpBody, OtlpController.receive);
router.post('/receive/:bucketId/v1/metrics', rawOtlpBody, OtlpController.receive);
router.post('/receive/:bucketId/v1/logs', rawOtlpBody, OtlpController.receive);

module.exports = router;
