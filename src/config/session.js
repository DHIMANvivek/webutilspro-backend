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
        // Shared domain removed/commented out to allow direct cross-site requests (host-only cookie)
        // domain: process.env.SESSION_DOMAIN || '.webutilspro.com',

        // CONDITIONAL SECURE:
        // If SESSION_COOKIE_SECURE is set, use it.
        // Otherwise, true if production, false if development.
        secure: process.env.SESSION_COOKIE_SECURE !== undefined
            ? process.env.SESSION_COOKIE_SECURE === 'true'
            : process.env.NODE_ENV === 'production',

        httpOnly: process.env.SESSION_COOKIE_HTTPONLY !== 'false',
        maxAge: parseInt(process.env.SESSION_MAX_AGE) || 1800000,

        // CONDITIONAL SAMESITE:
        // If COOKIE_SAME_SITE is set, use it.
        // If Secure is true -> use 'none' (for cross-site)
        // If Secure is false (localhost) -> MUST use 'lax' (browsers reject 'none' without secure)
        get sameSite() {
            if (process.env.COOKIE_SAME_SITE) return process.env.COOKIE_SAME_SITE;
            return this.secure ? 'none' : 'lax';
        }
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
