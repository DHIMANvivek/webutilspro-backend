module.exports = {
    // Servers
    PORT: process.env.PORT || 5000,
    NODE_ENV: process.env.NODE_ENV || 'development',

    // Rate Limiting
    RATE_LIMIT: {
        WINDOW_MS: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 60000,
        MAX_REQUESTS: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 30
    },

    // Cache
    CACHE_TTL: parseInt(process.env.CACHE_TTL) || 3600,

    // COR
    // CORS - Robust handling: Merge env with critical defaults to avoid missing www/api
    ALLOWED_ORIGINS: [
        ...(process.env.ALLOWED_ORIGINS?.split(',') || []),
        'http://localhost:3000',
        'https://webutilspro.com',
        'https://www.webutilspro.com',
        'https://webutilspro-backend.onrender.com',
        'https://webutilspro-backend.onrender.com',
        'https://webutilspro-backend-git-main-dhimanviveks-projects.vercel.app'
    ].filter((v, i, a) => a.indexOf(v) === i) // Dedupe
};

// cool
