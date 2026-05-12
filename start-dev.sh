#!/usr/bin/env bash
# start-dev.sh
# WSL2-optimized dev launcher for SvelteKit + Cloudflare D1.
# Tech Stack: SvelteKit / Bun / Cloudflare D1

set -euo pipefail

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PORT=3000
DB_NAME="gbf-account-db"
STARTUP_START=$(date +%s%3N)

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# ---------------------------------------------------------------------------
# Utilities
# ---------------------------------------------------------------------------

log_info() { echo -e "${BLUE}==>${NC} $1"; }
log_success() { echo -e "${GREEN}==>${NC} $1"; }
log_warn() { echo -e "${YELLOW}==>${NC} $1"; }
log_error() { echo -e "${RED}Error:${NC} $1"; }

require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    log_error "required command '$1' is not installed or not in PATH."
    exit 1
  fi
}

kill_port() {
  local port="$1"
  local pids=""

  if command -v ss >/dev/null 2>&1; then
    pids=$(ss -tlnp "sport = :$port" 2>/dev/null \
      | awk 'NR>1 {match($6, /pid=([0-9]+)/, a); if (a[1]) print a[1]}' \
      | sort -u || true)
    if [ -n "$pids" ]; then
      log_warn "Killing existing process(es) on port $port: $pids"
      echo "$pids" | xargs kill -9 2>/dev/null || true
      sleep 0.5
    fi
  else
    if command -v fuser >/dev/null 2>&1; then
      if fuser -k "${port}/tcp" 2>/dev/null; then
        log_warn "Killed process on port $port (via fuser)"
        sleep 0.5
      fi
    fi
  fi
}

# ---------------------------------------------------------------------------
# Commands
# ---------------------------------------------------------------------------

prepare() {
  cd "$PROJECT_ROOT"
  if [ ! -d "node_modules" ]; then
    log_info "node_modules missing, running bun install..."
    bun install
  fi

  log_info "Verifying database..."
  # Check for 'characters' table as a marker
  TABLE_CHECK=$(bunx wrangler d1 execute $DB_NAME --local --command "SELECT name FROM sqlite_master WHERE type='table' AND name='characters'" 2>/dev/null | grep "characters" || true)
  
  if [ -z "$TABLE_CHECK" ]; then
    log_warn "Database tables missing. Initializing..."
    bun run db:generate
    bun run db:migrate:local
  else
    log_success "Database verified."
  fi
}

cmd_up() {
  log_info "Starting full-stack dev server..."
  kill_port "$PORT"
  prepare
  
  log_success "Launching Wrangler Pages Dev on :$PORT..."
  # Use --ip 0.0.0.0 for WSL2 accessibility
  bunx wrangler pages dev --port "$PORT" --ip 0.0.0.0 &
  
  local dev_pid=$!
  
  # Health check
  local timeout=45
  local elapsed=0
  echo -n "==> Waiting for SvelteKit"
  while ! curl -sf "http://localhost:$PORT" >/dev/null 2>&1; do
    sleep 1
    elapsed=$((elapsed + 1))
    echo -n "."
    if [ "$elapsed" -ge "$timeout" ]; then
      echo ""
      log_error "Server did not become ready within ${timeout}s."
      kill "$dev_pid" 2>/dev/null || true
      exit 1
    fi
  done
  echo " ready (${elapsed}s)"

  STARTUP_END=$(date +%s%3N)
  ELAPSED=$(( (STARTUP_END - STARTUP_START) / 1000 ))

  echo ""
  echo -e "========================================="
  echo -e "  ${GREEN}Roster App : http://localhost:$PORT${NC}"
  echo -e "  Status     : Ready"
  echo -e "  Started in : ${ELAPSED}s"
  echo -e "========================================="
  echo ""
  echo "Press Ctrl-C to stop (stops this script, but services may background)."
  echo "Use './start-dev.sh down' to fully stop."
  wait
}

cmd_status() {
  echo -e "\n${BLUE}--- Project Status: Mikhagbf ---${NC}"
  
  # Check Port 3000
  if curl -sf "http://localhost:$PORT" >/dev/null 2>&1; then
    echo -e "Dev Server : ${GREEN}RUNNING${NC} (http://localhost:$PORT)"
  else
    echo -e "Dev Server : ${RED}STOPPED${NC}"
  fi

  # Check Wrangler process
  if pgrep -f "wrangler pages dev" >/dev/null; then
    echo -e "Wrangler   : ${GREEN}ACTIVE${NC}"
  else
    echo -e "Wrangler   : ${RED}INACTIVE${NC}"
  fi

  # Check Database
  if [ -f ".wrangler/state/v3/d1/miniflare-D1DatabaseObject/gbf-account-db.sqlite" ] || [ -d ".wrangler/state/v3/d1" ]; then
    echo -e "Local DB   : ${GREEN}INITIALIZED${NC}"
  else
    echo -e "Local DB   : ${YELLOW}NOT FOUND${NC}"
  fi

  echo -e "${BLUE}-------------------------------${NC}\n"
}

cmd_down() {
  log_info "Stopping all services..."
  kill_port "$PORT"
  # Also catch any stray wrangler processes
  pkill -f "wrangler pages dev" 2>/dev/null || true
  log_success "All services stopped."
}

cmd_reset() {
  log_warn "Resetting local environment..."
  cmd_down
  log_info "Re-launching..."
  cmd_up
}

# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

require_command bun
require_command curl

COMMAND=${1:-up}

case "$COMMAND" in
  up)
    cmd_up
    ;;
  status)
    cmd_status
    ;;
  down)
    cmd_down
    ;;
  reset)
    cmd_reset
    ;;
  *)
    echo "Usage: $0 {up|status|down|reset}"
    exit 1
    ;;
esac
