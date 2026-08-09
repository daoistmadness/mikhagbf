#!/usr/bin/env bash
# start-dev.sh
# WSL2-optimized TanStack Start + Cloudflare D1 dev launcher
# Usage: ./start-dev.sh [up|down|status|clean|reset|rebuild]

# ---------------------------------------------------------------------------
# Strict mode — but NOT set -e so we can handle errors gracefully
# ---------------------------------------------------------------------------
set -uo pipefail

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PORT=3000
DB_NAME="gbf-account-db"
WRANGLER_CMD="bunx wrangler"
BUILD_DIR="dist"
D1_PERSIST_PATH="./wrangler-state"
STARTUP_START=$(date +%s%3N)
EXPECTED_PACKAGE_NAME="gbf-account-manager"
EXPECTED_APP_MARKER="Mikhagbf"
NODE_CMD="${NODE_CMD:-$HOME/.nvm/versions/node/v24.13.0/bin/node}"

# Make non-interactive shells behave like the normal WSL dev shell.
if [ -d "$HOME/.bun/bin" ]; then
  export PATH="$PATH:$HOME/.bun/bin"
fi

WRANGLER_CMD="$NODE_CMD $PROJECT_ROOT/node_modules/wrangler/bin/wrangler.js"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m'

# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------
log_info()    { echo -e "${BLUE}==>${NC} $1"; }
log_success() { echo -e "${GREEN}==>${NC} $1"; }
log_warn()    { echo -e "${YELLOW}==>${NC} $1"; }
log_error()   { echo -e "${RED}[ERROR]${NC} $1" >&2; }
log_step()    { echo -e "${CYAN}----${NC} $1"; }

# ---------------------------------------------------------------------------
# Kill anything on the target port
# More reliable than the original — tries multiple methods
# ---------------------------------------------------------------------------
kill_port() {
  local port="$1"

  # Method 1: fuser (most reliable on WSL2)
  if command -v fuser >/dev/null 2>&1; then
    fuser -k "${port}/tcp" >/dev/null 2>&1 || true
    sleep 0.8
    return
  fi

  # Method 2: ss + kill
  if command -v ss >/dev/null 2>&1; then
    local pids
    pids=$(ss -tlnp "sport = :${port}" 2>/dev/null \
      | grep -oP '(?<=pid=)\d+' | sort -u || true)
    if [ -n "$pids" ]; then
      echo "$pids" | xargs -r kill -9 2>/dev/null || true
      sleep 0.8
    fi
    return
  fi

  # Method 3: lsof fallback
  if command -v lsof >/dev/null 2>&1; then
    local pids
    pids=$(lsof -ti "tcp:${port}" 2>/dev/null || true)
    if [ -n "$pids" ]; then
      echo "$pids" | xargs -r kill -9 2>/dev/null || true
      sleep 0.8
    fi
  fi
}

# Also kill any stray wrangler processes regardless of port
kill_wrangler() {
  pkill -f "wrangler pages dev" 2>/dev/null || true
  pkill -f "wrangler dev" 2>/dev/null || true
  pkill -f "miniflare" 2>/dev/null || true
  sleep 0.5
}

# ---------------------------------------------------------------------------
# Build — always rebuilds cleanly to avoid 404s from stale output
# The original script only built if .svelte-kit/cloudflare was missing,
# which caused 404s when source changed but build wasn't refreshed.
# ---------------------------------------------------------------------------
build_app() {
  log_step "Building TanStack Start app..."
  cd "$PROJECT_ROOT"

  # Full build
  if ! bun run build; then
    log_error "Build failed. Fix errors above before starting the dev server."
    exit 1
  fi

  if [ ! -d "$BUILD_DIR" ]; then
    log_error "Build succeeded but $BUILD_DIR is missing. Check vite build output."
    exit 1
  fi

  log_success "Build complete."
}

# ---------------------------------------------------------------------------
# Database check — verify tables exist
# ---------------------------------------------------------------------------
check_db() {
  log_step "Verifying local D1 database..."
  cd "$PROJECT_ROOT"

  local production_db_id="4208d1ff-4b33-43b3-a8e5-900b43ee37cf"
  local preview_db_id
  preview_db_id=$(sed -n 's/^preview_database_id = "\([^"]*\)"/\1/p' wrangler.toml | head -1)
  if [ -z "$preview_db_id" ] || [ "$preview_db_id" = "$production_db_id" ]; then
    log_error "Local development must use a non-production D1 preview_database_id."
    exit 1
  fi
  log_info "Local D1 safety check passed with preview database ${preview_db_id}."

  local table_check
  table_check=$($WRANGLER_CMD d1 execute "$DB_NAME" --local --persist-to "$D1_PERSIST_PATH" \
    --command "SELECT COUNT(*) AS table_count FROM sqlite_master WHERE type='table' AND name='characters'" 2>/dev/null \
    | grep -oP '"table_count":\s*\K\d+' | tail -1 || true)
  table_check="${table_check:-0}"

  if [ "$table_check" -eq 0 ]; then
    log_warn "Database tables missing — running migrations..."
    bun run db:generate 2>/dev/null || true
    if ! bun run db:migrate:local; then
      log_error "Migration failed. Check your schema.ts and drizzle.config.ts."
      exit 1
    fi
    log_success "Migrations applied."
  else
    log_success "Database verified."
  fi
}

# ---------------------------------------------------------------------------
# Health check — waits for the server to respond
# More robust than original: checks /api/characters not just /
# because wrangler can serve a 404 on / before routes are ready
# ---------------------------------------------------------------------------
wait_for_server() {
  local timeout=60
  local elapsed=0
  local url="http://localhost:${PORT}"

  echo -n "==> Waiting for server"
  while true; do
    # Check root content, not just any HTTP response on the port. This avoids
    # accepting a different local project that happens to be serving on :3000.
    local http_code
    local response_body
    response_body=$(curl -s -L --max-time 2 "${url}" 2>/dev/null || true)
    http_code=$(curl -s -o /dev/null -w "%{http_code}" "${url}" 2>/dev/null)
    http_code="${http_code:-000}"

    if [ "$http_code" != "000" ] && [ "$http_code" != "404" ] && echo "$response_body" | grep -q "$EXPECTED_APP_MARKER"; then
      echo ""
      return 0
    fi

    sleep 1
    elapsed=$((elapsed + 1))
    echo -n "."

    if [ "$elapsed" -ge "$timeout" ]; then
      echo ""
      log_error "Server did not become ready within ${timeout}s."
      log_error "Check wrangler output above for errors."
      return 1
    fi
  done
}

# ---------------------------------------------------------------------------
# Dependencies check
# ---------------------------------------------------------------------------
check_deps() {
  if [ ! -d "$PROJECT_ROOT/node_modules" ]; then
    log_step "Installing dependencies..."
    cd "$PROJECT_ROOT"
    bun install
  fi
}

# ---------------------------------------------------------------------------
# Commands
# ---------------------------------------------------------------------------

cmd_up() {
  cd "$PROJECT_ROOT"

  if [ ! -f "$PROJECT_ROOT/package.json" ] || ! grep -q "\"name\": \"$EXPECTED_PACKAGE_NAME\"" "$PROJECT_ROOT/package.json"; then
    log_error "Project root check failed. Expected $EXPECTED_PACKAGE_NAME at $PROJECT_ROOT."
    exit 1
  fi

  log_info "Starting GBF Roster Manager dev server..."
  echo ""

  # 1. Kill anything already running
  log_step "Clearing port ${PORT}..."
  kill_wrangler
  kill_port "$PORT"

  # 2. Dependencies
  check_deps

  # 3. Always rebuild — this is the main fix for the 404 problem
  build_app

  # 4. Database
  check_db

  # 5. Launch wrangler
  echo ""
  log_step "Launching Wrangler Dev on :${PORT}..."
  log_info "D1 persist path: ${D1_PERSIST_PATH}"

  $WRANGLER_CMD dev dist/server/server.js \
    --assets=dist/client \
    --port "$PORT" \
    --ip 0.0.0.0 \
    --persist-to "$D1_PERSIST_PATH" \
    --log-level warn \
    2>&1 &

  local dev_pid=$!

  # 6. Wait for server to be ready
  if ! wait_for_server; then
    kill "$dev_pid" 2>/dev/null || true
    exit 1
  fi

  # 7. Success output
  local startup_end
  startup_end=$(date +%s%3N)
  local elapsed_sec=$(( (startup_end - STARTUP_START) / 1000 ))

  echo ""
  echo -e "  ${GREEN}==========================================${NC}"
  echo -e "  ${GREEN}  Roster App : http://localhost:${PORT}${NC}"
  echo -e "  ${GREEN}  LAN Access : http://$(hostname -I | awk '{print $1}'):${PORT}${NC}"
  echo -e "  ${GREEN}  Status     : Ready${NC}"
  echo -e "  ${GREEN}  Started in : ${elapsed_sec}s${NC}"
  echo -e "  ${GREEN}==========================================${NC}"
  echo ""
  echo "  Ctrl-C to stop | ./start-dev.sh down to force stop"
  echo ""

  # Wait for wrangler process
  wait "$dev_pid" 2>/dev/null || true
}

cmd_rebuild() {
  log_info "Rebuilding and restarting..."
  kill_wrangler
  kill_port "$PORT"
  build_app
  check_db
  cmd_up
}

cmd_status() {
  cd "$PROJECT_ROOT"
  echo ""
  echo -e "${BLUE}--- GBF Roster Manager Status ---${NC}"

  # Dev server
  local http_code
  http_code=$(curl -s -o /dev/null -w "%{http_code}" "http://localhost:${PORT}" 2>/dev/null)
  http_code="${http_code:-000}"
  if [ "$http_code" != "000" ] && [ "$http_code" != "404" ]; then
    echo -e "  Dev Server : ${GREEN}RUNNING${NC} → http://localhost:${PORT} (HTTP ${http_code})"
  else
    echo -e "  Dev Server : ${RED}STOPPED${NC} or returning 404"
  fi

  # Wrangler process
  if pgrep -f "wrangler pages dev" >/dev/null 2>&1; then
    echo -e "  Wrangler   : ${GREEN}ACTIVE${NC} (PID: $(pgrep -f 'wrangler pages dev' | head -1))"
  else
    echo -e "  Wrangler   : ${RED}INACTIVE${NC}"
  fi

  # Build output
  if [ -d "$BUILD_DIR" ]; then
    local build_age
    build_age=$(find "$BUILD_DIR" -name "_worker.js" -printf "%Ts\n" 2>/dev/null | head -1 || echo "unknown")
    echo -e "  Build      : ${GREEN}EXISTS${NC} ($BUILD_DIR)"
  else
    echo -e "  Build      : ${RED}MISSING${NC} — run ./start-dev.sh rebuild"
  fi

  # Database
  local db_dir="${D1_PERSIST_PATH}/v3/d1"
  if [ -d "$db_dir" ]; then
    local char_count
    char_count=$($WRANGLER_CMD d1 execute "$DB_NAME" --local --persist-to "$D1_PERSIST_PATH" \
      --command "SELECT COUNT(*) AS character_count FROM characters" 2>/dev/null \
      | grep -oP '"character_count":\s*\K\d+' | tail -1 || true)
    char_count="${char_count:-?}"
    echo -e "  Local DB   : ${GREEN}INITIALIZED${NC} (~${char_count} characters)"
    echo -e "  D1 Persist : ${GREEN}${D1_PERSIST_PATH}${NC}"
  else
    echo -e "  Local DB   : ${YELLOW}NOT FOUND${NC}"
    echo -e "  D1 Persist : ${YELLOW}${D1_PERSIST_PATH}${NC}"
  fi

  echo -e "${BLUE}---------------------------------${NC}"
  echo ""
}

cmd_down() {
  log_info "Stopping all services..."
  kill_wrangler
  kill_port "$PORT"
  log_success "All services stopped."
}

cmd_clean() {
  log_info "Cleaning build caches..."
  rm -rf dist .tanstack node_modules/.vite .wrangler/tmp
  log_success "Caches cleared. Run ./start-dev.sh up to rebuild."
}

cmd_reset() {
  log_warn "Full reset: stopping services, clearing caches, rebuilding..."
  cmd_down
  rm -rf dist .tanstack node_modules/.vite .wrangler/tmp "$D1_PERSIST_PATH"
  cmd_up
}

# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

if ! command -v bun >/dev/null 2>&1; then
  log_error "bun is not installed or not in PATH."
  exit 1
fi

if [ ! -x "$NODE_CMD" ]; then
  log_error "Node.js runtime not found at $NODE_CMD."
  log_error "Set NODE_CMD=/path/to/node before running this script."
  exit 1
fi

if ! command -v curl >/dev/null 2>&1; then
  log_error "curl is not installed or not in PATH."
  exit 1
fi

COMMAND="${1:-up}"

case "$COMMAND" in
  up)      cmd_up ;;
  down)    cmd_down ;;
  status)  cmd_status ;;
  clean)   cmd_clean ;;
  reset)   cmd_reset ;;
  rebuild) cmd_rebuild ;;
  *)
    echo "Usage: $0 {up|down|status|clean|reset|rebuild}"
    echo ""
    echo "  up       — build and start dev server (default)"
    echo "  down     — stop all services"
    echo "  status   — show current status"
    echo "  clean    — clear build caches"
    echo "  reset    — stop + clean + restart"
    echo "  rebuild  — rebuild without full reset"
    exit 1
    ;;
esac
