const mongoose = require('mongoose');

const otlpCaptureSchema = new mongoose.Schema({
    bucketId: {
        type: String,
        required: true,
        index: true
    },
    signal: {
        type: String,
        default: 'traces'
    },
    transport: {
        type: String,
        default: 'http'
    },
    contentType: String,
    authorizationType: String,
    decoded: mongoose.Schema.Types.Mixed,
    raw: mongoose.Schema.Types.Mixed,
    headers: mongoose.Schema.Types.Mixed,
    query: mongoose.Schema.Types.Mixed,
    ip: String,
    receivedAt: {
        type: Date,
        default: Date.now,
        expires: 86400 * 3
    }
});

module.exports = mongoose.model('OtlpCapture', otlpCaptureSchema);
