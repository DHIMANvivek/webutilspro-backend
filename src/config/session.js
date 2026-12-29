const crypto = require('crypto');
const MongoStore = require('connect-mongo').default;

const isProduction = process.env.NODE_ENV === 'production';
const configuredSecure = process.env.SESSION_COOKIE_SECURE;
const cookieSecure = configuredSecure !== undefined
    ? configuredSecure === 'true'
    : (isProduction ? 'auto' : false);

const cookieSameSite = process.env.COOKIE_SAME_SITE
    || (isProduction ? 'none' : 'lax');

/**
 * Session configuration
 * Configured to use MongoStore to prevent memory leaks in production
 */
const sessionConfig = {
    // This file is public, so a fixed fallback would be no secret. A random one only ends sessions at a restart.
    secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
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
        // Set SESSION_DOMAIN (for example, `.webutilspro.com`) when the frontend and API
        // need to share the cookie across subdomains.
        domain: process.env.SESSION_DOMAIN || undefined,

        // Use secure cookies automatically in production when the proxy marks the request as HTTPS.
        secure: cookieSecure,

        httpOnly: process.env.SESSION_COOKIE_HTTPONLY !== 'false',
        maxAge: parseInt(process.env.SESSION_MAX_AGE) || 1800000,

        // Cross-site requests need SameSite=None in production; localhost keeps Lax.
        sameSite: cookieSameSite,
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
    domain: sessionConfig.cookie.domain || 'host-only',
    nodeEnv: process.env.NODE_ENV,
    secureEnv: process.env.SESSION_COOKIE_SECURE
});

module.exports = sessionConfig;
