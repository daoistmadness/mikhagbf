#!/usr/bin/env bash
set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LOG_FILE="${PROJECT_ROOT}/test-results/e2e-server-smoke.log"
mkdir -p "${PROJECT_ROOT}/test-results"

cd "${PROJECT_ROOT}"
rm -f "${LOG_FILE}"

server_pid=""
cleanup() {
  if [ -n "${server_pid}" ] && kill -0 "${server_pid}" 2>/dev/null; then
    kill -TERM "${server_pid}" 2>/dev/null || true
    wait "${server_pid}" 2>/dev/null || true
  fi
  ALCHEMY_STAGE=e2e bash "${PROJECT_ROOT}/start-dev.sh" down >>"${LOG_FILE}" 2>&1 || true
}
trap cleanup EXIT INT TERM

ALCHEMY_STAGE=e2e bash "${PROJECT_ROOT}/start-dev.sh" up >"${LOG_FILE}" 2>&1 &
server_pid=$!

healthy=0
for _ in $(seq 1 120); do
  if curl --fail --silent --show-error --max-time 2 http://127.0.0.1:3000/api/health >/dev/null; then
    healthy=1
    break
  fi
  sleep 1
done

if [ "${healthy}" -ne 1 ]; then
  echo 'E2E server did not become healthy.' >&2
  sed -n '1,240p' "${LOG_FILE}" >&2 || true
  exit 1
fi

echo 'E2E server health probe passed.'
