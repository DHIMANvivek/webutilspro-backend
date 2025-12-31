const crypto = require('crypto');
const Cache = require('../models/Cache');
const { CACHE_TTL } = require('../config/constants');

// Generate cache key from request body
const generateCacheKey = (endpoint, body) => {
    const data = JSON.stringify({ endpoint, ...body });
    return crypto.createHash('sha256').update(data).digest('hex');
};

// Cache middleware
const cacheMiddleware = async (req, res, next) => {
    try {
        const cacheKey = generateCacheKey(req.path, req.body);

        // Try to find cached response
        const cached = await Cache.findOne({
            key: cacheKey,
            expiresAt: { $gt: new Date() }
        });

        if (cached) {
            // Increment hit counter
            await Cache.updateOne(
                { _id: cached._id },
                { $inc: { hits: 1 } }
            );

            // Mark as cache hit for analytics
            req.cacheHit = true;

            console.log(`✅ Cache HIT for ${req.path}`);
            return res.json({
                ...cached.response,
                cached: true,
                cacheKey
            });
        }

        // Cache miss - store original json method
        req.cacheHit = false;
        req.cacheKey = cacheKey;
        const originalJson = res.json.bind(res);

        // Override json method to cache response
        res.json = function (data) {
            // Don't cache errors
            if (!res.statusCode || res.statusCode >= 400) {
                return originalJson(data);
            }

            // Save to cache using upsert to avoid duplicate key errors from race conditions
            Cache.findOneAndUpdate(
                { key: req.cacheKey },
                {
                    $set: {
                        endpoint: req.path,
                        response: data,
                        expiresAt: new Date(Date.now() + CACHE_TTL * 1000)
                    },
                    $setOnInsert: { hits: 1 }
                },
                { upsert: true, new: true }
            ).catch(err => console.error('Cache save error:', err));

            console.log(`💾 Cached response for ${req.path}`);
            return originalJson(data);
        };

        next();
    } catch (error) {
        console.error('Cache middleware error:', error);
        next(); // Continue even if caching fails
    }
};

module.exports = { cacheMiddleware, generateCacheKey };
