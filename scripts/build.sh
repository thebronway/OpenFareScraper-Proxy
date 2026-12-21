#!/bin/sh
set -e

# 1. Verify strict lockfile parity, TypeScript types, and Vitest suite
./scripts/test.sh

# 2. Build the production image (enforcing npm ci) and restart OpenFareScraper-Proxy
docker compose up -d --build

# 3. Wait for the container health endpoint to report ready
HEALTH_PORT="${ADMIN_PORT:-}"
if [ -z "$HEALTH_PORT" ] && [ -f .env ]; then
  HEALTH_PORT="$(grep -E '^[[:space:]]*ADMIN_PORT=' .env | tail -n 1 | cut -d'=' -f2- | tr -d '[:space:]"'\''')"
fi
HEALTH_PORT="${HEALTH_PORT:-4100}"
HEALTH_URL="http://127.0.0.1:${HEALTH_PORT}/api/health"

echo "Waiting for OpenFareScraper-Proxy health check at ${HEALTH_URL}..."
ATTEMPTS=0
MAX_ATTEMPTS=20
while [ "$ATTEMPTS" -lt "$MAX_ATTEMPTS" ]; do
  if RESPONSE="$(curl -fsS --max-time 3 "$HEALTH_URL" 2>/dev/null)"; then
    echo "Health check passed: ${RESPONSE}"
    exit 0
  fi
  ATTEMPTS=$((ATTEMPTS + 1))
  sleep 2
done

echo "ERROR: OpenFareScraper-Proxy did not become healthy at ${HEALTH_URL} after $((MAX_ATTEMPTS * 2))s." >&2
exit 1
