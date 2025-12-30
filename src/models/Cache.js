const mongoose = require('mongoose');

const cacheSchema = new mongoose.Schema({
    key: {
        type: String,
        required: true,
        unique: true,
        index: true
    },
    endpoint: {
        type: String,
        required: true,
        index: true
    },
    response: mongoose.Schema.Types.Mixed,
    hits: {
        type: Number,
        default: 1
    },
    expiresAt: {
        type: Date,
        required: true,
        expires: 0  // TTL index - will auto-delete when expiresAt is reached
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

module.exports = mongoose.model('Cache', cacheSchema);
