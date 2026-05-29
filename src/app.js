require('dotenv').config();
require('./tracing');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const fs = require('fs');
const path = require('path');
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
const blogRoutes = require('./routes/blog.routes'); // [NEW]
const notificationRoutes = require('./routes/notification.routes'); // [NEW] Push Notifications
const blogGenerator = require('./services/blog-generator.service'); // [NEW] Auto-blogger
const mediaRoutes = require('./routes/media.routes'); // [NEW] AI Media Generator
const githubRoutes = require('./routes/github.routes'); // [NEW] Git Insights
const gitlabRoutes = require('./routes/gitlab.routes'); // [NEW] GitLab Integration
const qrcodeRoutes = require('./routes/qrcode.routes'); // [NEW] Image to QR Feature
const toolsRoutes = require('./routes/tools.routes'); // [NEW] ISO-Architect infrastructure status
const webhookRoutes = require('./routes/webhook.routes'); // [NEW] Webhook Inspector
const otlpRoutes = require('./routes/otlp.routes'); // [NEW] OTLP Endpoint Inspector
const flociRoutes = require('./routes/floci.routes'); // [NEW] Floci Cloud Lab
const flociService = require('./services/floci.service');

const http = require('http');
const socketIo = require('socket.io');

// Initialize Express app
const app = express();
const server = http.createServer(app);

// Start Auto-Blogging Scheduler (Run immediately then every 4 hours)
// Delay slightly to allow DB connection
setTimeout(() => {
    blogGenerator.processNewArticles();
}, 10000);

setInterval(() => {
    blogGenerator.processNewArticles();
}, 4 * 60 * 60 * 1000); // 4 hours

// Initialize Socket.io
const io = socketIo(server, {
    cors: {
        origin: ALLOWED_ORIGINS,
        methods: ["GET", "POST"],
        credentials: true
    }
});

// Socket.io connection handling
io.on('connection', (socket) => {
    console.log('New client connected:', socket.id);

    socket.on('join-room', (roomId) => {
        socket.join(roomId);
        console.log(`Socket ${socket.id} joined room ${roomId}`);
    });

    socket.on('drawing', (data) => {
        // Broadcast drawing data to everyone in the room except the sender
        socket.to(data.roomId).emit('drawing', data);
    });

    socket.on('draw-image', (data) => {
        socket.to(data.roomId).emit('draw-image', data);
    });

    socket.on('draw-text', (data) => {
        socket.to(data.roomId).emit('draw-text', data);
    });

    socket.on('typing', (data) => {
        socket.to(data.roomId).emit('typing', data);
    });

    socket.on('clear-canvas', (roomId) => {
        io.to(roomId).emit('clear-canvas');
    });

    socket.on('floci:join', ({ sessionId }) => {
        const session = flociService.getSession(sessionId);
        if (!session) {
            socket.emit('floci:terminal-error', { error: 'Session not found or expired' });
            return;
        }

        socket.join(`floci:${sessionId}`);
        socket.emit('floci:terminal-output', {
            command: null,
            output: [
                'Connected to WebUtilsPro Cloud Lab.',
                `Endpoint: ${session.endpoint}`,
                'Type "help" for allowed AWS lab commands.'
            ].join('\n')
        });
    });

    socket.on('floci:terminal-command', async ({ sessionId, command }) => {
        const roomId = `floci:${sessionId}`;

        try {
            const result = await flociService.executeTerminalCommand(sessionId, command);
            socket.emit('floci:terminal-output', {
                command,
                output: result.output,
                clear: result.clear
            });
            socket.to(roomId).emit('floci:terminal-output', {
                command,
                output: result.output,
                clear: result.clear
            });
        } catch (error) {
            socket.emit('floci:terminal-error', {
                command,
                error: error.message || 'Failed to execute lab command'
            });
        }
    });

    socket.on('disconnect', () => {
        console.log('Client disconnected:', socket.id);
    });
});

app.set('socketio', io);

// Connect to MongoDB
if (!process.env.MONGODB_URI) {
    console.error('❌ FATAL: MONGODB_URI is not defined in environment variables.');
    // Keep alive briefly to ensure log persistence
    setTimeout(() => process.exit(1), 1000);
} else {
    connectDB();
}

// Security & Middleware
app.set('trust proxy', 1); // Trust first proxy (Nginx)
app.use(helmet());

// Dynamic CORS configuration
app.use((req, res, next) => {
    // Public notification endpoints should allow any origin
    const publicNotificationPaths = [
        '/api/notifications/config',
        '/api/notifications/subscribe',
        '/api/notifications/unsubscribe',
        '/api/notifications/track-click'
    ];

    if (publicNotificationPaths.some(path => req.path.startsWith(path))) {
        // Allow any origin for public notification routes
        cors({
            origin: true, // Echoes the request origin
            credentials: true
        })(req, res, next);
    } else {
        // Restrictive CORS for other routes
        cors({
            origin: ALLOWED_ORIGINS,
            credentials: true
        })(req, res, next);
    }
});

// Session middleware (BEFORE routes)
app.use(session(sessionConfig));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(morgan('dev'));
app.use(logger);

// Static files
// In Lambda, use /tmp for writable storage; in development, use local paths
const isLambda = !!process.env.AWS_EXECUTION_ENV || !!process.env.LAMBDA_TASK_ROOT;
const uploadBaseDir = isLambda ? '/tmp/uploads' : path.join(__dirname, '../public/uploads');

console.log(`[Config] Upload Directory: ${uploadBaseDir} (Lambda: ${isLambda})`);

app.use('/uploads', cors({ origin: ALLOWED_ORIGINS }), express.static(uploadBaseDir));

// Ensure upload directories exist
const uploadDirs = [
    uploadBaseDir,
    path.join(uploadBaseDir, 'tools'),
    path.join(uploadBaseDir, 'blog'),
    path.join(uploadBaseDir, 'qrcodes')
];

uploadDirs.forEach(dir => {
    try {
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
            console.log(`✅ Created directory: ${dir}`);
        }
    } catch (error) {
        console.error(`⚠️  Failed to create directory ${dir}:`, error.message);
        // Don't crash the app, just log the error
    }
});

// Rate limiting
app.use('/api', rateLimiter);

// Routes
app.use('/api', healthRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/woo', wooCommerceRoutes);
app.use('/api/mcp', mcpRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/blog', blogRoutes); // [NEW]
app.use('/api/notifications', notificationRoutes); // [NEW] Push Notifications
app.use('/api/media', mediaRoutes); // [NEW] AI Media Generator
app.use('/api/github', githubRoutes); // [NEW] Git Insights
app.use('/api/gitlab', gitlabRoutes); // [NEW] GitLab Integration
app.use('/api/qrcode', qrcodeRoutes); // [NEW] Image to QR Feature
app.use('/api/tools', toolsRoutes); // [NEW] ISO-Architect infrastructure status
app.use('/api/webhooks', webhookRoutes); // [NEW] Webhook Inspector
app.use('/api/otlp', otlpRoutes); // [NEW] OTLP Endpoint Inspector
app.use('/api/floci', flociRoutes); // [NEW] Floci Cloud Lab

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
server.listen(PORT, () => {
    console.log(`
🚀 WebUtilsPro API Server Started!
📡 Port: ${PORT}
🌍 Environment: ${process.env.NODE_ENV}
📊 Health: http://localhost:${PORT}/api/health
📈 Stats: http://localhost:${PORT}/api/stats
🛒 WooCommerce: http://localhost:${PORT}/api/woo/status
🎨 Socket.io: Enabled
    `);
});

module.exports = app;
