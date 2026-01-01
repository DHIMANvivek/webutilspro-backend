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
        // CRITICAL FIX: Browsers reject SameSite=None if Secure is false. 
        // We must ensure that if we are forcing insecure (dev/test), we use Lax.
        get sameSite() {
            // Respect explicit env var first
            if (process.env.COOKIE_SAME_SITE) return process.env.COOKIE_SAME_SITE;
            // If we are running securely (production default or explicit true), we can use None for cross-site
            if (this.secure) return 'none';
            // If insecure (development or overridden), we MUST use Lax (or Strict)
            return 'lax';
        }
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
