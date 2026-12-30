#!/bin/sh
set -e

# Runs a bridge so OpenFareScraper's browser probes can use the development relay, with the pairing from probe-pairing.sh.
#   ./scripts/probe-browser-bridge.sh   until Ctrl+C
# The bridge has no sign-in, so it publishes no port: only containers on the ofsp-probe Docker network reach it.
# In openfarescraper/, run a probe on that network. This is a real search from the relay's connection:
#   docker run --rm --shm-size=1gb --network ofsp-probe -v "$(pwd)/scripts:/app/scripts:ro" thebronway/openfarescraper:latest \
#     node scripts/probes/cli.mjs --engine kayak --proxy http://ofsp-bridge:8899
docker network inspect ofsp-probe > /dev/null 2>&1 || docker network create ofsp-probe > /dev/null
docker run --rm --init --name ofsp-bridge --network ofsp-probe --add-host host.docker.internal:host-gateway \
  -v "$(pwd):/app" -w /app node:24-bookworm-slim npx tsx scripts/probes/browserBridge.ts host.docker.internal:4111
