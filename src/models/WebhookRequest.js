const mongoose = require('mongoose');

const webhookRequestSchema = new mongoose.Schema({
    bucketId: {
        type: String,
        required: true,
        index: true
    },
    method: {
        type: String,
        required: true
    },
    headers: mongoose.Schema.Types.Mixed,
    // Exactly the text that was sent.
    raw: String,
    query: mongoose.Schema.Types.Mixed,
    ip: String,
    receivedAt: {
        type: Date,
        default: Date.now,
        expires: 86400 * 3 // Requests last 3 days
    }
});

module.exports = mongoose.model('WebhookRequest', webhookRequestSchema);
