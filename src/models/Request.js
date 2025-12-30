const mongoose = require('mongoose');

const requestSchema = new mongoose.Schema({
    endpoint: {
        type: String,
        required: true,
        index: true
    },
    ip: {
        type: String,
        required: true
    },
    userAgent: String,
    requestBody: mongoose.Schema.Types.Mixed,
    responseStatus: Number,
    responseTime: Number,
    cacheHit: {
        type: Boolean,
        default: false
    },
    timestamp: {
        type: Date,
        default: Date.now,
        index: true
    }
});

// Index for analytics queries
requestSchema.index({ endpoint: 1, timestamp: -1 });

module.exports = mongoose.model('Request', requestSchema);
