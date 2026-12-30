#!/bin/bash
# =============================================================================
# SoloSaaS Production Deployment Script
# Configure via environment variables:
#   DEPLOY_SERVER_IP    (required) server IP or hostname
#   DEPLOY_SERVER_USER  (optional) SSH user, defaults to root
# Example: DEPLOY_SERVER_IP=203.0.113.10 ./deploy.sh
# Strategy: Build on server using Node.js v22 + pnpm
# =============================================================================

set -e

SERVER_USER="${DEPLOY_SERVER_USER:-root}"
SERVER_IP="${DEPLOY_SERVER_IP:?Set DEPLOY_SERVER_IP to the target server IP or hostname}"
SERVER_DIR="/www/wwwroot/solo.ai80.vip"
APP_NAME="solosass"
REPO_URL="https://github.com/yiancode/solosass-template.git"

echo "🚀 SoloSaaS Production Deployment"
echo "=================================="
echo "Target: ${SERVER_USER}@${SERVER_IP}:${SERVER_DIR}"
echo "Strategy: Server-side build (Node.js v22)"
echo ""

ssh "${SERVER_USER}@${SERVER_IP}" bash << 'REMOTE_SCRIPT'
set -e

SERVER_DIR="/www/wwwroot/solo.ai80.vip"
APP_NAME="solosass"
REPO_URL="https://github.com/yiancode/solosass-template.git"

# Fixed binary paths on this server
NODE_BIN="/www/server/nodejs/v22.18.0/bin/node"
PNPM_BIN="/www/server/nodejs/v22.18.0/bin/pnpm"
PM2_BIN="/www/server/nodejs/v22.18.0/bin/pm2"
export PATH="/www/server/nodejs/v22.18.0/bin:$PATH"

echo "  📍 node: $($NODE_BIN --version)"
echo "  📍 pnpm: $($PNPM_BIN --version)"

SRC_DIR="/tmp/solosass-src"

echo ""
echo "📥 Step 1: Pulling latest code..."
if [ -d "$SRC_DIR/.git" ]; then
  cd "$SRC_DIR"
  git fetch origin main
  git reset --hard origin/main
else
  rm -rf "$SRC_DIR"
  git clone --depth=1 "$REPO_URL" "$SRC_DIR"
  cd "$SRC_DIR"
fi
echo "  ✅ Code up to date ($(git rev-parse --short HEAD))"

# Copy .env.local from live dir
if [ -f "$SERVER_DIR/.env.local" ]; then
  cp "$SERVER_DIR/.env.local" "$SRC_DIR/.env.local"
  echo "  ✅ Copied .env.local"
else
  echo "  ⚠️  No .env.local found — ensure it exists for first deploy"
fi

echo ""
echo "📦 Step 2: Installing dependencies..."
cd "$SRC_DIR"
$PNPM_BIN install --frozen-lockfile
echo "  ✅ Dependencies installed"

echo ""
echo "🗄️  Step 3: Pushing DB schema..."
$PNPM_BIN db:push
echo "  ✅ DB schema updated"

echo ""
echo "🔨 Step 4: Building application..."
$PNPM_BIN build
echo "  ✅ Build completed"

echo ""
echo "🔧 Step 5: Deploying to live directory..."

# Backup .env.local
[ -f "$SERVER_DIR/.env.local" ] && cp "$SERVER_DIR/.env.local" /tmp/.env.local.bak

# Clear live dir (preserve .env.local, logs, .user.ini)
mkdir -p "$SERVER_DIR/logs"
cd "$SERVER_DIR"
find . -maxdepth 1 \
  ! -name '.env.local' ! -name '.env' ! -name '.user.ini' ! -name 'logs' ! -name '.' \
  -exec rm -rf {} + 2>/dev/null || true

# Deploy standalone output
cp -a "$SRC_DIR/.next/standalone/." "$SERVER_DIR/"
mkdir -p "$SERVER_DIR/.next/static"
cp -a "$SRC_DIR/.next/static/." "$SERVER_DIR/.next/static/"
[ -d "$SRC_DIR/public" ] && cp -a "$SRC_DIR/public/." "$SERVER_DIR/public/"
[ -d "$SRC_DIR/.velite" ] && { mkdir -p "$SERVER_DIR/.velite"; cp -a "$SRC_DIR/.velite/." "$SERVER_DIR/.velite/"; }
cp "$SRC_DIR/ecosystem.config.js" "$SERVER_DIR/"

# Restore .env.local
[ -f /tmp/.env.local.bak ] && mv /tmp/.env.local.bak "$SERVER_DIR/.env.local"

chown -R www:www "$SERVER_DIR" 2>/dev/null || true
echo "  ✅ Files deployed"

echo ""
echo "🚦 Step 6: Restarting PM2..."
cd "$SERVER_DIR"
$PM2_BIN stop $APP_NAME 2>/dev/null || true
$PM2_BIN delete $APP_NAME 2>/dev/null || true
$PM2_BIN start ecosystem.config.js
$PM2_BIN save
$PM2_BIN startup 2>/dev/null || true
echo ""
$PM2_BIN status

# Only confirm a release after strict database and homepage checks.
for attempt in 1 2 3 4 5; do
  if PORT=3000 "$NODE_BIN" "$SRC_DIR/scripts/check-release.mjs"; then
    echo "✅ Schema and homepage checks passed"
    break
  fi
  if [ "$attempt" -eq 5 ]; then
    echo "❌ Release checks failed. Check the app and PM2 logs." >&2
    exit 1
  fi
  sleep 2
done

# Cleanup
rm -rf "$SRC_DIR"
echo ""
echo "🎉 Deployment complete!"
REMOTE_SCRIPT

echo ""
echo "🎉 Done! Visit: https://solo.ai80.vip"
echo ""
echo "📝 Useful commands (run on server):"
echo "   pm2 logs solosass    - View logs"
echo "   pm2 restart solosass - Restart app"
echo "   pm2 status           - Check status"
