#!/bin/sh
set -e

# Verify strict lockfile parity, sync container node_modules when lockfile changes, run TypeScript typecheck, and run Vitest in Docker.
# better-sqlite3 install runs node-gyp, which needs Python and make even when it uses the bundled prebuilt binary.
docker run --rm -v "$(pwd):/app" -w /app node:24-bookworm-slim sh -c '
  set -e
  LOCK_HASH=$(sha256sum package-lock.json | cut -d" " -f1)
  if [ ! -f node_modules/.lock-hash ] || [ "$(cat node_modules/.lock-hash)" != "$LOCK_HASH" ]; then
    apt-get update > /dev/null
    apt-get install -y --no-install-recommends python3 make g++ > /dev/null
    npm ci
    printf "%s" "$LOCK_HASH" > node_modules/.lock-hash
  fi
  npm ci --dry-run > /dev/null && npx tsc --noEmit --incremental false && npm test
'
