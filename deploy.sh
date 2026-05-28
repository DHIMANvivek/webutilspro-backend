#!/bin/bash

# WebUtilsPro Backend Deployment Script
# Usage: ./deploy.sh

set -e  # Exit on error

echo "🚀 Starting deployment..."

# Navigate to backend directory
cd "${BACKEND_DIR:-$HOME/webutilspro-backend}"

# Stash any local changes
echo "📦 Stashing local changes..."
git stash

# Pull latest code from main branch
echo "⬇️  Pulling latest code..."
git pull origin main

# Install/update dependencies
echo "📚 Installing dependencies..."
npm install

# Restart PM2 process
echo "🔄 Restarting application..."
pm2 restart webutilspro-api

# Save PM2 configuration
echo "💾 Saving PM2 configuration..."
pm2 save

# Wait for app to start
sleep 3

# Health check
echo "🏥 Running health check..."
if curl -f http://localhost:4000/api/notifications/projects > /dev/null 2>&1; then
    echo "✅ Deployment successful! API is responding."
else
    echo "⚠️  Warning: API health check failed. Check logs with: pm2 logs"
fi

# Show current status
echo "📊 Current status:"
pm2 list

echo "✨ Deployment complete!"
echo "📝 View logs: pm2 logs webutilspro-api"
