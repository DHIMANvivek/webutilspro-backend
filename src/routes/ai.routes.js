const express = require('express');
const router = express.Router();
const { explainError } = require('../controllers/errorExplainer.controller');
const { optimizePrompt } = require('../controllers/promptOptimizer.controller');
const { cacheMiddleware } = require('../middleware/cache');

// AI routes with caching
router.post('/explain-error', cacheMiddleware, explainError);
router.post('/optimize-prompt', cacheMiddleware, optimizePrompt);

// Clear cache endpoint (for development)
router.post('/clear-cache', async (req, res) => {
    try {
        const Cache = require('../models/Cache');
        await Cache.deleteMany({});
        res.json({ success: true, message: 'Cache cleared successfully' });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

module.exports = router;
