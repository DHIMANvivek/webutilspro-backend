const rateLimit = require('express-rate-limit');
const { RATE_LIMIT } = require('../config/constants');

const limit = (max, options) => rateLimit({
    windowMs: RATE_LIMIT.WINDOW_MS,
    max,
    message: {
        error: 'Too many requests',
        message: 'You have exceeded the limits. Please wait a moment.',
        retryAfter: RATE_LIMIT.WINDOW_MS / 1000
    },
    standardHeaders: true,
    legacyHeaders: false,
    ...options
});

// "/webhooks/receive/<id>", "/otlp/captures/<id>" and so on. Each temporary address has a limit of its own,
// so that one busy visitor doesn't use up what everybody shares.
const inbox = (req) => req.path.match(/^\/(?:webhooks|otlp)\/(?:receive|requests|captures)\/[^/]+/)?.[0];
// The name of the host comes from the visitor, so it can't decide who is let through.
const free = (req) => process.env.NODE_ENV !== 'production' || req.path === '/health';

module.exports = [
    limit(1000, { skip: free }),
    limit(100, { skip: (req) => free(req) || Boolean(inbox(req)) }),
    limit(100, { skip: (req) => free(req) || !inbox(req), keyGenerator: inbox })
];
