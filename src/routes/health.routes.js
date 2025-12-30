const express = require('express');
const router = express.Router();
const Request = require('../models/Request');
const Cache = require('../models/Cache');

// Health check
router.get('/health', (req, res) => {
    res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        environment: process.env.NODE_ENV
    });
});

// API Statistics
router.get('/stats', async (req, res) => {
    try {
        const [totalRequests, cacheStats, recentRequests] = await Promise.all([
            Request.countDocuments(),
            Cache.aggregate([
                {
                    $group: {
                        _id: null,
                        totalCached: { $sum: 1 },
                        totalHits: { $sum: '$hits' }
                    }
                }
            ]),
            Request.find()
                .sort({ timestamp: -1 })
                .limit(10)
                .select('endpoint responseTime cacheHit timestamp')
        ]);

        res.json({
            totalRequests,
            cache: cacheStats[0] || { totalCached: 0, totalHits: 0 },
            recentRequests
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch stats' });
    }
});

module.exports = router;
