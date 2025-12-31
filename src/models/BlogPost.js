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
    category: {
        type: String,
        required: true,
        index: true
    },
    targetTool: {
        type: String, // The href of the tool it promotes, e.g., '/tools/regex-tester'
        required: true
    },
    tags: [String],
    status: {
        type: String,
        enum: ['draft', 'published'],
        default: 'published'
    },
    author: {
        type: String,
        default: 'WebUtilsPro AI'
    },
    createdAt: {
        type: Date,
        default: Date.now,
        index: true
    }
});

module.exports = mongoose.model('BlogPost', blogPostSchema);
