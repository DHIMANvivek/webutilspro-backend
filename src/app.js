require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const session = require('express-session');
const connectDB = require('./config/database');
const sessionConfig = require('./config/session');
const { ALLOWED_ORIGINS, PORT } = require('./config/constants');
const rateLimiter = require('./middleware/rateLimiter');
const logger = require('./middleware/logger');
const errorHandler = require('./middleware/errorHandler');

// Routes
const aiRoutes = require('./routes/ai.routes');
const healthRoutes = require('./routes/health.routes');
const wooCommerceRoutes = require('./routes/woocommerce.routes');
const mcpRoutes = require('./routes/mcp.routes');
const contactRoutes = require('./routes/contact.routes');
const blogRoutes = require('./routes/blog.routes');

// Initialize Express app
const app = express();

// Connect to MongoDB
// Connect to MongoDB
if (!process.env.MONGODB_URI) {
    console.error('❌ FATAL: MONGODB_URI is not defined in environment variables.');
    // Keep alive briefly to ensure log persistence
    setTimeout(() => process.exit(1), 1000);
} else {
    connectDB();
}

// Security & Middleware
app.use(helmet());
app.use(cors({
    origin: ALLOWED_ORIGINS,
    credentials: true
}));

// Session middleware (BEFORE routes)
app.use(session(sessionConfig));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(morgan('dev'));
app.use(logger);

// Rate limiting
app.use('/api', rateLimiter);

// Routes
app.use('/api', healthRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/woo', wooCommerceRoutes);
app.use('/api/mcp', mcpRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/blog', blogRoutes);

// Root endpoint
app.get('/', (req, res) => {
    res.json({
        name: 'WebUtilsPro API',
        version: '1.0.0',
        status: 'running',
        endpoints: {
            health: '/api/health',
            stats: '/api/stats',
            ai: {
                explainError: 'POST /api/ai/explain-error',
                optimizePrompt: 'POST /api/ai/optimize-prompt'
            },
            woocommerce: {
                connect: 'POST /api/woo/connect',
                status: 'GET /api/woo/status',
                products: 'GET /api/woo/products',
                orders: 'GET /api/woo/orders'
            },
            mcp: {
                connect: 'POST /api/mcp/connect',
                status: 'GET /api/mcp/status',
                tools: 'GET /api/mcp/tools',
                executeTool: 'POST /api/mcp/execute-tool',
                chat: 'POST /api/mcp/chat'
            },
            contact: {
                submit: 'POST /api/contact'
            },
            blog: {
                list: 'GET /api/blog',
                detail: 'GET /api/blog/:slug',
                generate: 'POST /api/blog/generate'
            }
        }
    });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({
        error: 'Not Found',
        message: `Cannot ${req.method} ${req.path}`
    });
});

// Error handler (must be last)
app.use(errorHandler);

// Start server
app.listen(PORT, () => {
    console.log(`
🚀 WebUtilsPro API Server Started!
📡 Port: ${PORT}
🌍 Environment: ${process.env.NODE_ENV}
📊 Health: http://localhost:${PORT}/api/health
📈 Stats: http://localhost:${PORT}/api/stats
🛒 WooCommerce: http://localhost:${PORT}/api/woo/status
    `);
});

module.exports = app;
