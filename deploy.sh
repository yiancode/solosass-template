#!/bin/bash
# =============================================================================
# SoloSaaS Production Deployment Script
# Target: solo.ai80.vip (106.53.117.99)
# Directory: /www/wwwroot/solo.ai80.vip
# =============================================================================

set -e
export COPYFILE_DISABLE=1

# Configuration
SERVER_USER="root"
SERVER_IP="106.53.117.99"
SERVER_DIR="/www/wwwroot/solo.ai80.vip"
APP_NAME="solosass"

echo "🚀 SoloSaaS Production Deployment"
echo "=================================="
echo "Target: ${SERVER_USER}@${SERVER_IP}:${SERVER_DIR}"
echo ""

# Step 1: Build locally
echo "📦 Step 1: Building project locally..."
pnpm install --frozen-lockfile
pnpm build

echo "✅ Build completed successfully"
echo ""

# Step 2: Prepare standalone package
echo "📋 Step 2: Preparing deployment package..."

DEPLOY_DIR="/tmp/solosass-deploy"
rm -rf "$DEPLOY_DIR"
mkdir -p "$DEPLOY_DIR"

# Copy standalone build (contains server.js + minimal node_modules)
# Use archive mode so PNPM symlinks remain intact.
cp -a .next/standalone/. "$DEPLOY_DIR/"

# Copy static assets (not included in standalone)
mkdir -p "$DEPLOY_DIR/.next/static"
cp -a .next/static/. "$DEPLOY_DIR/.next/static/"

# Copy public directory
if [ -d "public" ]; then
  mkdir -p "$DEPLOY_DIR/public"
  cp -a public/. "$DEPLOY_DIR/public/"
fi

# Copy velite content output
if [ -d ".velite" ]; then
  mkdir -p "$DEPLOY_DIR/.velite"
  cp -a .velite/. "$DEPLOY_DIR/.velite/"
fi

# Copy ecosystem config
cp ecosystem.config.js "$DEPLOY_DIR/"

echo "✅ Deployment package ready ($(du -sh $DEPLOY_DIR | cut -f1))"
echo ""

# Step 3: Upload to server
echo "📤 Step 3: Uploading to server..."

# Create deployment archive
cd /tmp
tar -czf solosass-deploy.tar.gz -C solosass-deploy .
ARCHIVE_SIZE=$(du -sh solosass-deploy.tar.gz | cut -f1)
echo "   Archive size: ${ARCHIVE_SIZE}"
cd - > /dev/null

# Upload archive
scp /tmp/solosass-deploy.tar.gz "${SERVER_USER}@${SERVER_IP}:/tmp/"

echo "✅ Upload completed"
echo ""

# Step 4: Deploy on server
echo "🔧 Step 4: Deploying on server..."

ssh "${SERVER_USER}@${SERVER_IP}" << 'REMOTE_SCRIPT'
set -e

SERVER_DIR="/www/wwwroot/solo.ai80.vip"
APP_NAME="solosass"

# Resolve PM2 binary on BT Panel / standard Node installs.
PM2_BIN="$(command -v pm2 || true)"
if [ -z "$PM2_BIN" ] && [ -x "/www/server/nodejs/v22.18.0/bin/pm2" ]; then
  PM2_BIN="/www/server/nodejs/v22.18.0/bin/pm2"
fi

# Ensure PM2 is installed
if [ -z "$PM2_BIN" ]; then
  echo "  📥 Installing PM2..."
  npm install -g pm2
  PM2_BIN="$(command -v pm2 || true)"
fi

# Create logs directory
mkdir -p "${SERVER_DIR}/logs"

# Stop existing PM2 process
"$PM2_BIN" stop $APP_NAME 2>/dev/null || true
"$PM2_BIN" delete $APP_NAME 2>/dev/null || true

# Backup .env.local if exists
if [ -f "$SERVER_DIR/.env.local" ]; then
  cp "$SERVER_DIR/.env.local" /tmp/.env.local.bak
  echo "  📁 Backed up .env.local"
fi

# Clean old deployment (preserve .env.local and logs)
cd "$SERVER_DIR"
find . -maxdepth 1 ! -name '.env.local' ! -name '.env' ! -name '.user.ini' ! -name 'logs' ! -name '.' -exec rm -rf {} + 2>/dev/null || true

# Extract new deployment
tar -xzf /tmp/solosass-deploy.tar.gz -C "$SERVER_DIR"
rm -f /tmp/solosass-deploy.tar.gz

# Restore .env.local if it was backed up
if [ -f /tmp/.env.local.bak ] && [ ! -f "$SERVER_DIR/.env.local" ]; then
  mv /tmp/.env.local.bak "$SERVER_DIR/.env.local"
  echo "  📁 Restored .env.local"
fi

# Set permissions for deploy-managed files only.
find "$SERVER_DIR" -maxdepth 1 \
  \( -name '.next' -o -name '.velite' -o -name 'node_modules' -o -name 'public' -o -name 'server.js' -o -name 'package.json' -o -name 'ecosystem.config.js' \) \
  -exec chown -R www:www {} + 2>/dev/null || echo "  ⚠️  Some files could not be chowned; continuing"

# Start with PM2
cd "$SERVER_DIR"
"$PM2_BIN" start ecosystem.config.js
"$PM2_BIN" save

# Setup PM2 startup on boot
"$PM2_BIN" startup 2>/dev/null || true

echo ""
echo "✅ Deployment completed!"
echo ""

# Show status
"$PM2_BIN" status
echo ""

# Test if app responds
sleep 3
if curl -s -o /dev/null -w "%{http_code}" http://localhost:3000 | grep -q "200\|301\|302"; then
  echo "✅ Application is responding on port 3000"
else
  echo "⚠️  Application may still be starting up. Check: pm2 logs solosass"
fi
REMOTE_SCRIPT

echo ""
echo "🎉 Deployment to solo.ai80.vip completed successfully!"
echo "   Visit: https://solo.ai80.vip"
echo ""
echo "📝 Useful commands (run on server):"
echo "   pm2 logs solosass    - View logs"
echo "   pm2 restart solosass - Restart app"
echo "   pm2 status           - Check status"

# Cleanup
rm -rf /tmp/solosass-deploy /tmp/solosass-deploy.tar.gz
