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
const healthRoutes = require('./routes/health.routes');
const mcpRoutes = require('./routes/mcp.routes');
const contactRoutes = require('./routes/contact.routes');
const blogRoutes = require('./routes/blog.routes'); // [NEW]
const notificationRoutes = require('./routes/notification.routes'); // [NEW] Push Notifications
const mediaRoutes = require('./routes/media.routes'); // [NEW] AI Media Generator
const githubRoutes = require('./routes/github.routes'); // [NEW] Git Insights
const gitlabRoutes = require('./routes/gitlab.routes'); // [NEW] GitLab Integration
const webhookRoutes = require('./routes/webhook.routes'); // [NEW] Webhook Inspector
const otlpRoutes = require('./routes/otlp.routes'); // [NEW] OTLP Endpoint Inspector

const http = require('http');
const socketIo = require('socket.io');

// Initialize Express app
const app = express();
const server = http.createServer(app);

// Initialize Socket.io
const io = socketIo(server, {
    cors: {
        origin: ALLOWED_ORIGINS,
        methods: ["GET", "POST"],
        credentials: true
    }
});

// Socket.io connection handling. Anybody can send anything here, so nothing is taken for granted.
const isRoom = (roomId) => typeof roomId === 'string' && roomId.length > 0 && roomId.length <= 100;

io.on('connection', (socket) => {
    socket.on('join-room', (roomId) => {
        if (isRoom(roomId)) socket.join(roomId);
    });

    // Passed on to everybody else in the room. Nothing is stored.
    for (const event of ['drawing', 'draw-image', 'draw-text', 'typing']) {
        socket.on(event, (data) => {
            if (isRoom(data?.roomId)) socket.to(data.roomId).emit(event, data);
        });
    }

    socket.on('clear-canvas', (roomId) => {
        if (isRoom(roomId)) io.to(roomId).emit('clear-canvas');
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

    // Temporary addresses take requests from everywhere, also from the code of a web page.
    if (/^\/api\/(webhooks|otlp)\/receive\//.test(req.path)) {
        cors()(req, res, next);
    } else if (publicNotificationPaths.some(path => req.path.startsWith(path))) {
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

// Webhooks are kept exactly as they were sent, whatever their format. Signatures only match the original text.
app.use('/api/webhooks/receive', express.raw({ type: () => true, limit: '1mb' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
// On the live server only failures are written down, because its log files are never deleted.
app.use(morgan('dev', { skip: (req, res) => process.env.NODE_ENV === 'production' && res.statusCode < 500 }));
app.use(logger);

// Static files
// In Lambda, use /tmp for writable storage; in development, use local paths
const isLambda = !!process.env.AWS_EXECUTION_ENV || !!process.env.LAMBDA_TASK_ROOT;
const uploadBaseDir = isLambda ? '/tmp/uploads' : path.join(__dirname, '../public/uploads');

console.log(`[Config] Upload Directory: ${uploadBaseDir} (Lambda: ${isLambda})`);

// Printed QR codes can point here, so old pictures stay reachable. Other kinds of files are never served.
app.use('/uploads', (req, res, next) => (/\.(png|jpe?g|gif|webp|mp4)$/i.test(req.path) ? next() : res.sendStatus(404)), cors({ origin: ALLOWED_ORIGINS }), express.static(uploadBaseDir));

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
// The website does without ai, woo, tools and qrcode, so they aren't connected any more.
// Before you connect one again, think about who can call it, and with what.
app.use('/api', healthRoutes);
app.use('/api/mcp', mcpRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/blog', blogRoutes); // [NEW]
app.use('/api/notifications', notificationRoutes); // [NEW] Push Notifications
app.use('/api/media', mediaRoutes); // [NEW] AI Media Generator
app.use('/api/github', githubRoutes); // [NEW] Git Insights
app.use('/api/gitlab', gitlabRoutes); // [NEW] GitLab Integration
app.use('/api/webhooks', webhookRoutes); // [NEW] Webhook Inspector
app.use('/api/otlp', otlpRoutes); // [NEW] OTLP Endpoint Inspector

// Root endpoint
app.get('/', (req, res) => {
    res.json({
        name: 'WebUtilsPro API',
        version: '1.0.0',
        status: 'running',
        endpoints: {
            health: '/api/health',
            stats: '/api/stats',
            webhooks: {
                create: 'POST /api/webhooks/create',
                receive: 'ANY /api/webhooks/receive/:bucketId',
                requests: 'GET /api/webhooks/requests/:bucketId'
            },
            otlp: {
                create: 'POST /api/otlp/create',
                receive: 'POST /api/otlp/receive/:bucketId/v1/traces',
                captures: 'GET /api/otlp/captures/:bucketId'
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
🎨 Socket.io: Enabled
    `);
});

module.exports = app;
