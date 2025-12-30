const rateLimit = require('express-rate-limit');
const { RATE_LIMIT } = require('../config/constants');

const limiter = rateLimit({
    windowMs: RATE_LIMIT.WINDOW_MS,
    max: RATE_LIMIT.MAX_REQUESTS,
    message: {
        error: 'Too many requests',
        message: `You have exceeded the ${RATE_LIMIT.MAX_REQUESTS} requests in ${RATE_LIMIT.WINDOW_MS / 1000} seconds limit!`,
        retryAfter: RATE_LIMIT.WINDOW_MS / 1000
    },
    standardHeaders: true,
    legacyHeaders: false,
    // Skip rate limiting for health checks and localhost
    skip: (req) => {
        if (req.path === '/api/health') return true;
        const ip = req.ip || req.connection.remoteAddress;
        return ip === '127.0.0.1' || ip === '::1' || req.hostname === 'localhost';
    }
});

module.exports = limiter;
