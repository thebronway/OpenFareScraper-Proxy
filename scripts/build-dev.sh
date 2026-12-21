#!/bin/sh
set -e

# 1. Verify strict lockfile parity, TypeScript types, and Vitest suite
./scripts/test.sh

# 2. Build the development image and restart the development instance only
docker compose -f docker-compose.dev.yml up -d --build

# 3. Wait for the development health endpoint to report ready
HEALTH_URL="http://127.0.0.1:4110/api/health"

echo "Waiting for OpenFareScraper-Proxy development health check at ${HEALTH_URL}..."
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

echo "ERROR: OpenFareScraper-Proxy development instance did not become healthy at ${HEALTH_URL}." >&2
exit 1
