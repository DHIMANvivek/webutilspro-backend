const mongoose = require('mongoose');

/**
 * GitCache Model
 * Stores cached GitHub API responses to reduce API calls and improve performance
 * Automatically expires documents after TTL using MongoDB TTL index
 */
const gitCacheSchema = new mongoose.Schema({
    // User identifier (GitHub user ID)
    userId: {
        type: String,
        required: true,
        index: true
    },

    // Unique cache key (e.g., "repos:page:1", "commits:owner:repo:branch")
    cacheKey: {
        type: String,
        required: true,
        index: true
    },

    // Cached data from GitHub API
    data: {
        type: mongoose.Schema.Types.Mixed,
        required: true
    },

    // Expiration timestamp
    expiresAt: {
        type: Date,
        required: true
        // Note: TTL index is defined separately below (line ~43)
    }
}, {
    timestamps: true // Adds createdAt and updatedAt
});

// Compound index for efficient lookups
gitCacheSchema.index({ userId: 1, cacheKey: 1 }, { unique: true });

// TTL index - MongoDB automatically deletes expired documents
gitCacheSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

/**
 * Static method to get or set cache
 * @param {string} userId - GitHub user ID
 * @param {string} cacheKey - Cache key
 * @param {Function} fetchFn - Function to fetch data if cache miss
 * @param {number} ttlSeconds - Time to live in seconds (default: 3600 = 1 hour)
 * @returns {Promise<any>} Cached or fresh data
 */
gitCacheSchema.statics.getOrSet = async function (userId, cacheKey, fetchFn, ttlSeconds = 3600) {
    // Try to find cached data
    const cached = await this.findOne({
        userId,
        cacheKey,
        expiresAt: { $gt: new Date() }
    });

    if (cached) {
        return cached.data;
    }

    // Cache miss - fetch fresh data
    const freshData = await fetchFn();

    // Store in cache
    await this.findOneAndUpdate(
        { userId, cacheKey },
        {
            userId,
            cacheKey,
            data: freshData,
            expiresAt: new Date(Date.now() + ttlSeconds * 1000)
        },
        { upsert: true, new: true }
    );

    return freshData;
};

/**
 * Static method to invalidate cache for a user
 * @param {string} userId - GitHub user ID
 * @param {string} pattern - Cache key pattern (optional)
 */
gitCacheSchema.statics.invalidate = async function (userId, pattern = null) {
    const query = { userId };

    if (pattern) {
        query.cacheKey = new RegExp(pattern);
    }

    await this.deleteMany(query);
};

module.exports = mongoose.model('GitCache', gitCacheSchema);
