const mongoose = require('mongoose');

const blogPostSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true,
        trim: true
    },
    slug: {
        type: String,
        required: true,
        unique: true,
        index: true
    },
    content: {
        type: String,
        required: true
    },
    excerpt: {
        type: String,
        required: true
    },
    originalUrl: {
        type: String,
        required: true,
        unique: true // Prevent duplicate imports
    },
    sourceDomain: {
        type: String,
        required: true
    },
    originalAuthor: {
        type: String,
        default: 'Unknown'
    },
    tags: [{
        type: String
    }],
    mainImage: {
        type: String // URL to image
    },
    publishedAt: {
        type: Date,
        default: Date.now
    },
    isAIRevised: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true
});

module.exports = mongoose.model('BlogPost', blogPostSchema);
