#!/bin/sh
set -e

# Acts as OpenFareScraper's browser traffic against the relay the probe paired with last (see probe-pairing.sh).
#   ./scripts/probe-relay.sh [--address host:port]              load api.ipify.org and www.google.com through the relay,
#                                                               then check that example.com, local addresses, port 80 and plain HTTP are refused
#   ./scripts/probe-relay.sh --hold [n] [--address host:port]   keep n tunnels open (default 1) until the relay closes them
# These are live requests from the relay's connection. Uses the host network, so 127.0.0.1:4111 reaches the
# development relay on this host.
docker run --rm --network host -v "$(pwd):/app" -w /app node:24-bookworm-slim npx tsx scripts/probes/relayProbe.ts "$@"
