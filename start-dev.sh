#!/usr/bin/env bash
# start-dev.sh
# WSL2-optimized dev launcher for SvelteKit + Cloudflare D1.
# Tech Stack: SvelteKit / NPM / Wrangler

set -euo pipefail

STARTUP_START=$(date +%s%3N)

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEV_PID=""
PREP_PID=""
PORT=3000
DB_NAME="gbf-account-db"
STOPPED="0"

# ---------------------------------------------------------------------------
# Utilities
# ---------------------------------------------------------------------------

require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Error: required command '$1' is not installed or not in PATH."
    exit 1
  fi
}

cleanup() {
  if [ "$STOPPED" = "1" ]; then
    return
  fi
  STOPPED="1"

  echo ""
  echo "🛑 Stopping services..."
  [ -n "$DEV_PID" ] && kill "$DEV_PID" 2>/dev/null || true
  
  # Ensure the port is actually free
  kill_port "$PORT"
  echo "✅ Cleanup complete. Goodbye!"
}

trap cleanup EXIT SIGINT SIGTERM

kill_port() {
  local port="$1"
  local pids=""

  if command -v ss >/dev/null 2>&1; then
    pids=$(ss -tlnp "sport = :$port" 2>/dev/null \
      | awk 'NR>1 {match($6, /pid=([0-9]+)/, a); if (a[1]) print a[1]}' \
      | sort -u || true)
    if [ -n "$pids" ]; then
      echo "==> Killing existing process(es) on port $port: $pids"
      echo "$pids" | xargs kill -9 2>/dev/null || true
      sleep 0.5
    fi
  else
    if command -v fuser >/dev/null 2>&1; then
      if fuser -k "${port}/tcp" 2>/dev/null; then
        echo "==> Killed process on port $port (via fuser)"
        sleep 0.5
      fi
    fi
  fi
}

require_command npm
require_command curl

# ---------------------------------------------------------------------------
# Environment preparation
# ---------------------------------------------------------------------------

prepare_environment() {
  cd "$PROJECT_ROOT"
  if [ ! -d "node_modules" ]; then
    echo "==> node_modules missing, running npm install..."
    npm install
  else
    echo "==> node_modules found."
  fi

  echo "==> Verifying database..."
  # Check for 'characters' table as a marker
  TABLE_CHECK=$(npx wrangler d1 execute $DB_NAME --local --command "SELECT name FROM sqlite_master WHERE type='table' AND name='characters'" 2>/dev/null | grep "characters" || true)
  
  if [ -z "$TABLE_CHECK" ]; then
    echo "==> Database tables missing. Initializing..."
    npm run db:generate
    npm run db:migrate:local
  else
    echo "==> Database verified."
  fi
}

# ---------------------------------------------------------------------------
# Service launcher
# ---------------------------------------------------------------------------

start_dev() {
  cd "$PROJECT_ROOT"
  if [ "$UI_ONLY" = true ]; then
    echo "==> Starting UI-only server (Vite) on :$PORT"
    npm run dev:ui &
  else
    echo "==> Starting full-stack server (Wrangler) on :$PORT"
    # --ip 0.0.0.0 is critical for WSL2 to ensure accessibility from Windows host
    npx wrangler pages dev --port "$PORT" --ip 0.0.0.0 &
  fi
  DEV_PID=$!
}

# ---------------------------------------------------------------------------
# Health check
# ---------------------------------------------------------------------------

wait_for_service() {
  local name="$1"
  local url="$2"
  local timeout=45
  local elapsed=0

  echo -n "==> Waiting for $name"
  while ! curl -sf "$url" >/dev/null 2>&1; do
    sleep 1
    elapsed=$((elapsed + 1))
    echo -n "."
    if [ "$elapsed" -ge "$timeout" ]; then
      echo ""
      echo "Error: $name did not become ready within ${timeout}s."
      exit 1
    fi
  done
  echo " ready (${elapsed}s)"
}

# ---------------------------------------------------------------------------
# Main execution
# ---------------------------------------------------------------------------

UI_ONLY=false
for arg in "$@"; do
    if [ "$arg" == "--ui-only" ]; then
        UI_ONLY=true
    fi
done

echo "---------------------------------------------------"
echo "🚀 Granblue Roster - WSL2 Optimized Launcher"
echo "---------------------------------------------------"

echo "==> Clearing port $PORT..."
kill_port "$PORT"

echo "==> Preparing environment..."
prepare_environment

echo "==> Launching services..."
start_dev

# Health checks
wait_for_service "SvelteKit" "http://localhost:$PORT"

STARTUP_END=$(date +%s%3N)
ELAPSED=$(( (STARTUP_END - STARTUP_START) / 1000 ))

echo ""
echo "========================================="
echo "  Roster App : http://localhost:$PORT"
echo "  Mode       : $([ "$UI_ONLY" = true ] && echo "UI-Only" || echo "Full-Stack")"
echo "  Status     : Ready"
echo "  Started in : ${ELAPSED}s"
echo "========================================="
echo ""
echo "Press Ctrl-C to stop."
wait
