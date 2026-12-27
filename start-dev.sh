#!/usr/bin/env bash
# Alchemy-owned TanStack Start local development launcher.
# Usage: ./start-dev.sh [up|down|status|clean|reset|rebuild]

set -uo pipefail

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PORT="${PORT:-${ALCHEMY_DEV_PORT:-3000}}"
export ALCHEMY_DEV_PORT="${ALCHEMY_DEV_PORT:-$PORT}"
ALCHEMY_STAGE="${ALCHEMY_STAGE:-local}"
ALCHEMY_ENV_FILE="${ALCHEMY_ENV_FILE:-.env}"
EXPECTED_PACKAGE_NAME="gbf-account-manager"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m'

log_info()    { echo -e "${BLUE}==>${NC} $1"; }
log_success() { echo -e "${GREEN}==>${NC} $1"; }
log_warn()    { echo -e "${YELLOW}==>${NC} $1"; }
log_error()   { echo -e "${RED}[ERROR]${NC} $1" >&2; }
log_step()    { echo -e "${CYAN}----${NC} $1"; }

check_local_config() {
  cd "$PROJECT_ROOT"

  if [ ! -f "$ALCHEMY_ENV_FILE" ]; then
    log_error "Missing $ALCHEMY_ENV_FILE. Copy .env.example and set local values."
    return 1
  fi

  local key
  for key in PUBLIC_SITE_URL; do
    if ! grep -Eq "^[[:space:]]*(export[[:space:]]+)?${key}[[:space:]]*=[[:space:]]*[^[:space:]#]+" "$ALCHEMY_ENV_FILE"; then
      log_error "$key is required as a non-empty value in $ALCHEMY_ENV_FILE; its value is never printed."
      return 1
    fi
  done
}

check_project() {
  cd "$PROJECT_ROOT"

  if [ ! -f "$PROJECT_ROOT/package.json" ] || ! grep -q "\"name\": \"$EXPECTED_PACKAGE_NAME\"" "$PROJECT_ROOT/package.json"; then
    log_error "Project root check failed. Expected $EXPECTED_PACKAGE_NAME at $PROJECT_ROOT."
    return 1
  fi

  if ! bun run ci:assert-safe-stage -- local-runtime "$ALCHEMY_STAGE"; then
    log_error "Refusing to start an unexpected stage."
    return 1
  fi
}

check_deps() {
  if [ ! -d "$PROJECT_ROOT/node_modules" ]; then
    log_step "Installing dependencies..."
    cd "$PROJECT_ROOT"
    bun install || return 1
  fi
}

project_process_pids() {
  local pid command cwd
  while read -r pid command; do
    cwd="$(readlink -f "/proc/$pid/cwd" 2>/dev/null || true)"
    if [ "$cwd" != "$PROJECT_ROOT" ]; then
      continue
    fi
    case "$command" in
      *"/bun --bun alchemy dev"*|*"/node_modules/.bin/alchemy dev"*|*"/node_modules/alchemy/"*|*ViteChildRunner*|*workerd*--control-fd*) echo "$pid" ;;
    esac
  done < <(ps -eo pid=,args=)
}

kill_tree() {
  local pid="$1"
  local child
  for child in $(pgrep -P "$pid" 2>/dev/null || true); do
    kill_tree "$child"
  done
  kill -TERM "$pid" 2>/dev/null || true
}

stop_alchemy() {
  local pid
  local stopped=0
  local -a pids=()
  local -a survivors=()

  while IFS= read -r pid; do
    if [[ "$pid" =~ ^[0-9]+$ ]]; then
      pids+=("$pid")
    fi
  done < <(project_process_pids)

  for pid in "${pids[@]}"; do
    kill_tree "$pid"
    stopped=1
  done
  if [ "$stopped" -eq 1 ]; then
    sleep 1

    for pid in "${pids[@]}"; do
      if kill -0 "$pid" 2>/dev/null; then
        local state
        state="$(ps -o stat= -p "$pid" 2>/dev/null | awk '{print $1}')"
        if [[ -n "$state" && "$state" != Z* ]]; then
          survivors+=("$pid")
        fi
      fi
    done

    if [ "${#survivors[@]}" -gt 0 ]; then
      log_warn "Alchemy processes did not exit after SIGTERM; forcing SIGKILL for PIDs: ${survivors[*]}"
      for pid in "${survivors[@]}"; do
        kill -KILL "$pid" 2>/dev/null || true
      done
    fi
  fi
}

cmd_up() {
  cd "$PROJECT_ROOT"
  check_project || exit 1
  check_deps || exit 1
  check_local_config || exit 1

  log_info "Starting TanStack Start through Alchemy on http://localhost:${PORT}..."
  log_info "Alchemy owns Vite, workerd, HMR, and local D1 for stage ${ALCHEMY_STAGE}."
  log_info "Stop with Ctrl-C or ./start-dev.sh down."
  local -a alchemy_args=(--stage "$ALCHEMY_STAGE" --env-file "$ALCHEMY_ENV_FILE")
  if [[ "$ALCHEMY_STAGE" == "local" || "$ALCHEMY_STAGE" == "e2e" ]]; then
    # Force local D1 reconciliation so a pristine stage applies migrations
    # before the Worker becomes available to browser fixtures.
    alchemy_args+=(--force)
  fi
  local exit_code=0
  node ./node_modules/alchemy/bin/cli.js dev "${alchemy_args[@]}" || exit_code=$?

  if [ "$exit_code" -eq 130 ] || [ "$exit_code" -eq 0 ]; then
    echo ""
    log_success "Dev server stopped cleanly."
    exit 0
  else
    exit "$exit_code"
  fi
}

cmd_down() {
  log_info "Stopping project-owned Alchemy development processes..."
  stop_alchemy
  log_success "Project Alchemy processes stopped. Local Alchemy/D1 state was preserved."
}

cmd_status() {
  cd "$PROJECT_ROOT"
  echo ""
  echo -e "${BLUE}--- GBF Roster Manager Status ---${NC}"

  local http_code
  http_code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 3 "http://127.0.0.1:${PORT}" 2>/dev/null || true)
  if [ "$http_code" != "000" ] && [ "$http_code" != "404" ]; then
    echo -e "  Alchemy Dev : ${GREEN}RUNNING${NC} → http://localhost:${PORT} (HTTP ${http_code})"
  else
    echo -e "  Alchemy Dev : ${RED}STOPPED${NC}"
  fi

  local pids
  pids="$(project_process_pids | tr '\n' ' ')"
  if [ -n "${pids// /}" ]; then
    echo -e "  Processes   : ${GREEN}ACTIVE${NC} (project PIDs: ${pids})"
  else
    echo -e "  Processes   : ${RED}INACTIVE${NC}"
  fi

  if [ -d "$PROJECT_ROOT/.alchemy" ]; then
    echo -e "  Alchemy     : ${GREEN}LOCAL STATE PRESENT${NC} (.alchemy)"
  else
    echo -e "  Alchemy     : ${YELLOW}NO LOCAL STATE YET${NC}"
  fi
  echo -e "${BLUE}---------------------------------${NC}"
  echo ""
}

cmd_clean() {
  cd "$PROJECT_ROOT"
  log_info "Cleaning build caches without touching Alchemy or D1 state..."
  rm -rf dist .tanstack node_modules/.vite .wrangler/tmp
  log_success "Build caches cleared."
}

cmd_rebuild() {
  log_info "Restarting Alchemy development after cache cleanup..."
  cmd_down
  cmd_clean
  cmd_up
}

if ! command -v bun >/dev/null 2>&1; then
  log_error "bun is not installed or not in PATH."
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
  reset)   # reset and rebuild intentionally share the same cache-preserving flow.
           cmd_rebuild ;;
  rebuild) cmd_rebuild ;;
  *)
    echo "Usage: $0 {up|down|status|clean|reset|rebuild}"
    echo "       reset and rebuild are equivalent cache-preserving restart commands."
    exit 1
    ;;
esac
