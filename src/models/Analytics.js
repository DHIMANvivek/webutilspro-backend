const mongoose = require('mongoose');

const analyticsSchema = new mongoose.Schema({
    date: {
        type: Date,
        required: true,
        index: true
    },
    endpoint: {
        type: String,
        required: true,
        index: true
    },
    totalRequests: {
        type: Number,
        default: 0
    },
    cacheHits: {
        type: Number,
        default: 0
    },
    averageResponseTime: {
        type: Number,
        default: 0
    },
    errors: {
        type: Number,
        default: 0
    }
});

// Compound index for date + endpoint queries
analyticsSchema.index({ date: 1, endpoint: 1 }, { unique: true });

module.exports = mongoose.model('Analytics', analyticsSchema);
