#!/bin/sh
set -e

# Acts as OpenFareScraper against a relay: pairs with a code, then checks the paired and unpaired connections.
#   ./scripts/probe-pairing.sh '<ofsp1:code>' [--address host:port]   pair, then check
#   ./scripts/probe-pairing.sh [--address host:port]                  check the relay paired last
#   ./scripts/probe-pairing.sh --hold [--address host:port]           hold a paired connection until a revoke or re-pair closes it
# The probe keeps its client key in .probe/, which git ignores. Delete the folder to start again.
# Uses the host network, so 127.0.0.1:4111 reaches the development relay on this host.
docker run --rm --network host -v "$(pwd):/app" -w /app node:24-bookworm-slim npx tsx scripts/probes/pairingProbe.ts "$@"
