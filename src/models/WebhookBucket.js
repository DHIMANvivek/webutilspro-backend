const mongoose = require('mongoose');

const webhookBucketSchema = new mongoose.Schema({
    bucketId: {
        type: String,
        required: true,
        unique: true,
        index: true
    },
    createdAt: {
        type: Date,
        default: Date.now,
        expires: 86400 * 7 // Clear after 7 days
    }
});

module.exports = mongoose.model('WebhookBucket', webhookBucketSchema);
