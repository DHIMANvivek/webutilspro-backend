const rateLimit = require('express-rate-limit');
const { RATE_LIMIT } = require('../config/constants');

const limiter = rateLimit({
    windowMs: RATE_LIMIT.WINDOW_MS,
    max: 100, // Increased from 30 to allow batch operations
    message: {
        error: 'Too many requests',
        message: `You have exceeded the limits. Please wait a moment.`,
        retryAfter: RATE_LIMIT.WINDOW_MS / 1000
    },
    standardHeaders: true,
    legacyHeaders: false,
    // Skip rate limiting for health checks, localhost, and admin media routes
    skip: (req) => {
        if (req.path === '/api/health') return true;
        if (req.path.startsWith('/api/media')) return true; // Administrator routes
        const ip = req.ip || req.connection.remoteAddress;
        return ip === '127.0.0.1' || ip === '::1' || req.hostname === 'localhost';
    }
});

module.exports = limiter;
