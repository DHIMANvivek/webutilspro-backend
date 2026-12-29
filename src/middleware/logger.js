const Request = require('../models/Request');

/**
 * Counts which endpoints are used and how fast they answer. It leaves out who asked and what was sent:
 * no IP address, no browser, no body, and the pattern of the address instead of the ids in it.
 */
const logger = (req, res, next) => {
    const startTime = Date.now();

    res.on('finish', () => {
        Request.create({
            endpoint: req.route ? req.baseUrl + req.route.path : '(unknown)',
            responseStatus: res.statusCode,
            responseTime: Date.now() - startTime,
            cacheHit: req.cacheHit || false
        }).catch(err => console.error('Logging error:', err.message));
    });

    next();
};

module.exports = logger;
