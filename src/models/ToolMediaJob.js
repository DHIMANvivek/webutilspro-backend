const mongoose = require('mongoose');

const toolMediaJobSchema = new mongoose.Schema({
    toolId: {
        type: String,
        required: true,
        index: true
    },
    jobId: {
        type: String,
        required: true
    },
    status: {
        type: String,
        enum: ['PENDING', 'COMPLETED', 'FAILED'],
        default: 'PENDING'
    },
    type: {
        type: String,
        enum: ['IMAGE', 'VIDEO'],
        default: 'IMAGE'
    },
    imageUrl: {
        type: String
    },
    videoUrl: {
        type: String
    },
    token: {
        type: String // We save the token used to start the job, just in case
    },
    cookies: {
        type: String
    },
    error: {
        type: String
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    updatedAt: {
        type: Date,
        default: Date.now
    }
});

// Create a unique index for toolId + jobId + type to allow same jobId for different tools/types
toolMediaJobSchema.index({ toolId: 1, jobId: 1, type: 1 }, { unique: true });

toolMediaJobSchema.pre('save', function (next) {
    this.updatedAt = Date.now();
    next();
});

module.exports = mongoose.model('ToolMediaJob', toolMediaJobSchema);
