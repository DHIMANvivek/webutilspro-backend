const session = require('express-session');
//const MongoStore = require('connect-mongo');

/**
 * Session configuration
 * Currently using memory store (sessions lost on restart)
 * TODO: Switch to MongoStore after fixing import issue
 */
const sessionConfig = {
    secret: process.env.SESSION_SECRET || 'your-secret-key-change-this',
    resave: false,
    saveUninitialized: true, // Changed to true to ensure session is created immediately
    // Temporarily using default MemoryStore
    // store: MongoStore.create({
    //     mongoUrl: process.env.MONGODB_URI,
    //     dbName: process.env.DB_NAME || 'webutilspro',
    //     collectionName: 'sessions',
    // }),
    cookie: {
        secure: process.env.USE_SECURE_COOKIES === 'true', // Default to false for HTTP VPS support
        httpOnly: true,
        maxAge: parseInt(process.env.SESSION_MAX_AGE) || 1800000,
        sameSite: process.env.COOKIE_SAME_SITE || 'lax' // Default to lax for cross-origin dev/prod mismatch
    },
    name: 'webutilspro.sid',
    rolling: true
};

module.exports = sessionConfig;
