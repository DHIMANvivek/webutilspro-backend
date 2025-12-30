const Request = require('../models/Request');

const logger = async (req, res, next) => {
    const startTime = Date.now();

    // Override res.json to log after response
    const originalJson = res.json.bind(res);
    res.json = function (data) {
        const responseTime = Date.now() - startTime;

        // Log request asynchronously
        Request.create({
            endpoint: req.path,
            ip: req.ip || req.headers['x-forwarded-for'] || req.connection.remoteAddress,
            userAgent: req.headers['user-agent'],
            requestBody: req.body,
            responseStatus: res.statusCode,
            responseTime,
            cacheHit: req.cacheHit || false
        }).catch(err => console.error('Logging error:', err));

        return originalJson(data);
    };

    next();
};

module.exports = logger;
