#!/usr/bin/env bash
# ═══════════════════════════════════════════════════
#  Fedora Dynamic Island — Launch Script
# ═══════════════════════════════════════════════════

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "🚀 Starting Fedora Dynamic Island..."

# Check if Electron is installed
if [ ! -d "node_modules/electron" ]; then
  echo "📦 Installing dependencies..."
  npm install
fi

# Start the island
npm start
