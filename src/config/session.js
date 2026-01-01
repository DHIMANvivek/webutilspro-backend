const MongoStore = require('connect-mongo').default;

/**
 * Session configuration
 * Configured to use MongoStore to prevent memory leaks in production
 */
const sessionConfig = {
    secret: process.env.SESSION_SECRET || 'your-secret-key-change-this',
    resave: false,
    saveUninitialized: false, // Changed to false for better compliance and storage optimization
    store: MongoStore.create({
        mongoUrl: process.env.MONGODB_URI, // Uses the exact same URI as the main DB connection
        dbName: process.env.DB_NAME || 'webutilspro',
        collectionName: 'sessions', // Stores sessions in a separate collection
        ttl: parseInt(process.env.SESSION_MAX_AGE) / 1000 || 14 * 24 * 60 * 60, // 14 days default
        autoRemove: 'native' // Uses MongoDB's TTL index to auto-remove expired sessions
    }),
    cookie: {
        // Shared domain removed to allow direct cross-site requests (host-only cookie)
        // domain: process.env.SESSION_DOMAIN || '.webutilspro.com',

        // We are confirmed running on HTTPS, so we MUST use Secure=true
        secure: true,

        httpOnly: process.env.SESSION_COOKIE_HTTPONLY !== 'false',
        maxAge: parseInt(process.env.SESSION_MAX_AGE) || 1800000,

        // None + Secure is the gold standard for availability on HTTPS
        sameSite: 'none'
    },
    // New name to break any stuck cache/state
    name: 'webutilspro_v2.sid',
    rolling: true,
    proxy: true // Enable proxy Trust for secure cookies
};

console.log('[Config] Session Configuration:', {
    secure: sessionConfig.cookie.secure,
    httpOnly: sessionConfig.cookie.httpOnly,
    sameSite: sessionConfig.cookie.sameSite,
    nodeEnv: process.env.NODE_ENV,
    secureEnv: process.env.SESSION_COOKIE_SECURE
});

module.exports = sessionConfig;
