#!/bin/sh
set -eu

DATA_DIR="${DATABASE_PATH:+$(dirname "$DATABASE_PATH")}"
DATA_DIR="${DATA_DIR:-/app/data}"

# Started as root: make the data volume writable by the node user, then run this script again as node
if [ "$(id -u)" = "0" ]; then
  mkdir -p "$DATA_DIR"
  chown -R node:node "$DATA_DIR"
  exec setpriv --reuid=node --regid=node --init-groups "$0" "$@"
fi

export HOME=/home/node
export ADMIN_PORT="${ADMIN_PORT:-4100}"
export RELAY_PORT="${RELAY_PORT:-4101}"
export ADMIN_INTERNAL_PORT="${ADMIN_INTERNAL_PORT:-4199}"
# Next.js listens on loopback only. The admin gate on ADMIN_PORT checks each connection and forwards it.
# Docker sets HOSTNAME to the container ID, so set the Next.js listen address explicitly
export HOSTNAME=127.0.0.1
export PORT="$ADMIN_INTERNAL_PORT"

SHUTTING_DOWN=0
WEB_PID=""
GATE_PID=""
RELAY_PID=""
SLEEP_PID=""

shutdown() {
  if [ "$SHUTTING_DOWN" -eq 1 ]; then
    return
  fi
  SHUTTING_DOWN=1
  echo "[Entrypoint] Shutdown signal received. Stopping OpenFareScraper-Proxy processes..."

  if [ -n "$SLEEP_PID" ] && kill -0 "$SLEEP_PID" 2>/dev/null; then
    kill -TERM "$SLEEP_PID" 2>/dev/null || true
  fi

  if [ -n "$RELAY_PID" ] && kill -0 "$RELAY_PID" 2>/dev/null; then
    kill -TERM "$RELAY_PID" 2>/dev/null || true
  fi

  if [ -n "$GATE_PID" ] && kill -0 "$GATE_PID" 2>/dev/null; then
    kill -TERM "$GATE_PID" 2>/dev/null || true
  fi

  if [ -n "$WEB_PID" ] && kill -0 "$WEB_PID" 2>/dev/null; then
    kill -TERM "$WEB_PID" 2>/dev/null || true
  fi

  if [ -n "$RELAY_PID" ]; then
    wait "$RELAY_PID" 2>/dev/null || true
  fi

  if [ -n "$GATE_PID" ]; then
    wait "$GATE_PID" 2>/dev/null || true
  fi

  if [ -n "$WEB_PID" ]; then
    wait "$WEB_PID" 2>/dev/null || true
  fi

  echo "[Entrypoint] All processes stopped cleanly."
  exit 0
}

trap shutdown TERM INT

echo "[Entrypoint] Starting OpenFareScraper-Proxy admin server on ${HOSTNAME}:${ADMIN_INTERNAL_PORT} (uid=$(id -u))..."
node /app/server.js &
WEB_PID=$!

echo "[Entrypoint] Starting OpenFareScraper-Proxy admin gate on port ${ADMIN_PORT}..."
node /app/dist/admin-gate.cjs &
GATE_PID=$!

echo "[Entrypoint] Starting OpenFareScraper-Proxy relay on port ${RELAY_PORT}..."
node /app/dist/relay.cjs &
RELAY_PID=$!

while [ "$SHUTTING_DOWN" -eq 0 ]; do
  if ! kill -0 "$WEB_PID" 2>/dev/null; then
    WEB_EXIT=0
    wait "$WEB_PID" || WEB_EXIT=$?
    if [ "$SHUTTING_DOWN" -eq 0 ]; then
      echo "[Entrypoint] Admin server exited unexpectedly (code ${WEB_EXIT}). Stopping other processes..."
      SHUTTING_DOWN=1
      for PID in "$GATE_PID" "$RELAY_PID"; do
        if [ -n "$PID" ] && kill -0 "$PID" 2>/dev/null; then
          kill -TERM "$PID" 2>/dev/null || true
          wait "$PID" 2>/dev/null || true
        fi
      done
      exit "$WEB_EXIT"
    fi
    break
  fi

  if ! kill -0 "$GATE_PID" 2>/dev/null; then
    GATE_EXIT=0
    wait "$GATE_PID" || GATE_EXIT=$?
    if [ "$SHUTTING_DOWN" -eq 0 ]; then
      echo "[Entrypoint] Admin gate exited unexpectedly (code ${GATE_EXIT}). Stopping other processes..."
      SHUTTING_DOWN=1
      for PID in "$WEB_PID" "$RELAY_PID"; do
        if [ -n "$PID" ] && kill -0 "$PID" 2>/dev/null; then
          kill -TERM "$PID" 2>/dev/null || true
          wait "$PID" 2>/dev/null || true
        fi
      done
      exit "$GATE_EXIT"
    fi
    break
  fi

  if ! kill -0 "$RELAY_PID" 2>/dev/null; then
    RELAY_EXIT=0
    wait "$RELAY_PID" || RELAY_EXIT=$?
    if [ "$SHUTTING_DOWN" -eq 0 ]; then
      echo "[Entrypoint] Relay exited unexpectedly (code ${RELAY_EXIT}). Restarting in 5s..."
      sleep 5 &
      SLEEP_PID=$!
      wait "$SLEEP_PID" 2>/dev/null || true
      SLEEP_PID=""
      if [ "$SHUTTING_DOWN" -eq 0 ]; then
        node /app/dist/relay.cjs &
        RELAY_PID=$!
      fi
    fi
  fi

  sleep 1 &
  SLEEP_PID=$!
  wait "$SLEEP_PID" 2>/dev/null || true
  SLEEP_PID=""
done
