# WebUtilsPro Backend API

Backend API server for WebUtilsPro AI tools, powered by Express.js, MongoDB, and Hugging Face.

## Features

- ✅ AI Error Explainer - Analyze and explain code errors
- ✅ Prompt Optimizer - Improve AI prompts
- ✅ Smart Caching - Reduce API calls and improve speed
- ✅ Rate Limiting - Protect against abuse
- ✅ Analytics - Track usage and performance
- ✅ MongoDB Integration - Persistent storage
- ✅ Hugging Face AI - Multiple AI models

## Tech Stack

- **Runtime**: Node.js 18+
- **Framework**: Express.js
- **Database**: MongoDB Atlas
- **AI**: Hugging Face Inference API
- **Caching**: MongoDB-based cache with TTL
- **Process Manager**: PM2 (for production)

## Installation

### Local Development

```bash
# Install dependencies
npm install

# Copy environment file
cp .env.example .env

# Edit .env and add your Hugging Face API key
nano .env

# Start development server
npm run dev
```

### Production (VPS)

```bash
# Install PM2 globally
npm install -g pm2

# Install dependencies
npm install --production

# Set up environment variables
cp .env.example .env
nano .env

# Start with PM2
pm2 start ecosystem.config.js

# Save PM2 configuration
pm2 save

# Set PM2 to start on boot
pm2 startup
```

## Environment Variables

```env
NODE_ENV=production
PORT=5000

# Get your MongoDB URI from MongoDB Atlas
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/

# Get API key from https://huggingface.co/settings/tokens
HUGGINGFACE_API_KEY=hf_xxxxxxxxxxxxx

# Optional configurations
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX_REQUESTS=10
ALLOWED_ORIGINS=http://localhost:3000,https://webutilspro.com
SESSION_DOMAIN=.webutilspro.com
SESSION_COOKIE_SECURE=true
COOKIE_SAME_SITE=none
CACHE_TTL=3600

# OpenTelemetry tracing
OTEL_SERVICE_NAME=webutilspro-backend
OTEL_EXPORTER_OTLP_TRACES_ENDPOINT=http://localhost:4000/api/otlp/receive/YOUR_BUCKET_ID/v1/traces
OTEL_EXPORTER_OTLP_PROTOCOL=http/json
```

To trace the backend, create a new OTLP endpoint in the WebUtilsPro frontend tool, copy the traces URL, and paste it into `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT`. The backend starts tracing automatically from [src/tracing.js](src/tracing.js) when you run `npm run dev` or `npm start`.

The backend uses OTLP over HTTP with JSON, so the inspector can decode spans directly. Set `OTEL_SERVICE_NAME` if you want the traces to show a different service name in the UI.

For deployments behind a reverse proxy, make sure the proxy forwards `X-Forwarded-Proto` so secure cookies are recognized correctly.

For MCP connections, the `POST /api/mcp/connect` response now includes a `sessionId` field. If browser cookies are unavailable in production, send that value back on later MCP requests as the `X-MCP-Session-Id` header or `sessionId` field.

## API Endpoints

### Health Check
```bash
GET /api/health
```

### Statistics
```bash
GET /api/stats
```

### AI Error Explainer
```bash
POST /api/ai/explain-error
Content-Type: application/json

{
  "code": "function foo() { return bar; }",
  "error": "ReferenceError: bar is not defined"
}
```

### Prompt Optimizer
```bash
POST /api/ai/optimize-prompt
Content-Type: application/json

{
  "prompt": "write code for sorting an array"
}
```

## Project Structure

```
src/
├── config/          # Configuration files
├── models/          # MongoDB models
├── routes/          # API routes
├── controllers/     # Request handlers
├── middleware/      # Express middleware
├── services/        # Business logic
└── app.js          # Main application
```

## Caching

The API automatically caches responses for 1 hour (configurable). This:
- Reduces Hugging Face API calls
- Improves response times
- Saves bandwidth

## Rate Limiting

Default: 10 requests per minute per IP address to prevent abuse.

## Deployment

### Nginx Configuration (Optional)

```nginx
server {
    listen 80;
    server_name webutilspro-backend.vercel.app;
    
    location / {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

## Monitoring

```bash
# View logs
pm2 logs webutilspro-api

# Monitor resources
pm2 monit

# Restart server
pm2 restart webutilspro-api
```

## License

MIT
