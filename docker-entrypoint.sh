#!/usr/bin/env sh
set -eu

WEB_PORT="${PORT:-3000}"
export API_PORT="4000"
export API_PROXY_TARGET="${API_PROXY_TARGET:-http://127.0.0.1:4000}"

# Derive public HTTPS origins automatically from Render's injected external URL when omitted
if [ -n "${RENDER_EXTERNAL_URL:-}" ]; then
  export WEB_ORIGIN="${WEB_ORIGIN:-$RENDER_EXTERNAL_URL}"
  export API_BASE_URL="${API_BASE_URL:-$RENDER_EXTERNAL_URL}"
  export PUBLIC_APP_URL="${PUBLIC_APP_URL:-$RENDER_EXTERNAL_URL}"
fi

export STORAGE_DRIVER="${STORAGE_DRIVER:-local}"
export STORAGE_LOCAL_DIR="${STORAGE_LOCAL_DIR:-/tmp/dearyear-storage}"
export DATABASE_DIRECT_URL="${DATABASE_DIRECT_URL:-${DATABASE_URL:-}}"
mkdir -p "$STORAGE_LOCAL_DIR"

echo "Applying Prisma database migrations..."
./apps/api/node_modules/.bin/prisma migrate deploy --schema ./apps/api/prisma/schema.prisma

echo "Starting DearYear API on 127.0.0.1:${API_PORT}..."
PORT="$API_PORT" NODE_OPTIONS="${API_NODE_OPTIONS:---max-old-space-size=192}" \
  node ./apps/api/dist/main.js &
API_PID=$!

cleanup() {
  echo "Shutting down services..."
  kill -TERM "$API_PID" 2>/dev/null || true
  if [ -n "${WEB_PID:-}" ]; then
    kill -TERM "$WEB_PID" 2>/dev/null || true
  fi
}
trap cleanup INT TERM

# Wait for API liveness before accepting public traffic
READY=0
for i in $(seq 1 45); do
  if ! kill -0 "$API_PID" 2>/dev/null; then
    echo "API process exited unexpectedly during startup."
    exit 1
  fi
  if curl -sf "http://127.0.0.1:${API_PORT}/api/v1/health/live" > /dev/null 2>&1; then
    READY=1
    break
  fi
  sleep 1
done

if [ "$READY" -ne 1 ]; then
  echo "API failed readiness check within 45s."
  kill -TERM "$API_PID" 2>/dev/null || true
  exit 1
fi

echo "Starting DearYear Web on 0.0.0.0:${WEB_PORT}..."
NODE_OPTIONS="${WEB_NODE_OPTIONS:---max-old-space-size=192}" \
  ./apps/web/node_modules/.bin/next start ./apps/web -H 0.0.0.0 -p "$WEB_PORT" &
WEB_PID=$!

# Keep container alive while both processes remain up; exit non-zero if either dies
while kill -0 "$API_PID" 2>/dev/null && kill -0 "$WEB_PID" 2>/dev/null; do
  sleep 2
done

cleanup
wait "$API_PID" 2>/dev/null || true
wait "$WEB_PID" 2>/dev/null || true
exit 1
