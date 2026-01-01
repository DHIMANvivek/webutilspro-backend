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
        // Allow env var to explicitly override production default
        secure: process.env.SESSION_COOKIE_SECURE !== undefined
            ? process.env.SESSION_COOKIE_SECURE === 'true'
            : (process.env.NODE_ENV === 'production' || process.env.USE_SECURE_COOKIES === 'true'),
        httpOnly: process.env.SESSION_COOKIE_HTTPONLY !== 'false', // Default to true
        maxAge: parseInt(process.env.SESSION_MAX_AGE) || 1800000,
        sameSite: process.env.COOKIE_SAME_SITE || (process.env.NODE_ENV === 'production' ? 'none' : 'lax') // None required for cross-site
    },
    name: 'webutilspro.sid',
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
