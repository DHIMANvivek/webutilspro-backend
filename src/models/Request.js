const mongoose = require('mongoose');

const requestSchema = new mongoose.Schema({
    endpoint: {
        type: String,
        required: true,
        index: true
    },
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
    },
    // MongoDB deletes an entry when this moment has passed. Entries from before this field existed have none and stay.
    expiresAt: {
        type: Date,
        default: () => new Date(Date.now() + 30 * 86400 * 1000),
        expires: 0
    }
});

// Index for analytics queries
requestSchema.index({ endpoint: 1, timestamp: -1 });

module.exports = mongoose.model('Request', requestSchema);
