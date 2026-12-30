#!/bin/sh
set -e

# Checks a destination against the relay's rules and reports the address it resolved to, or why it was refused.
#   ./scripts/probe-destination.sh <host[:port]>             check only; the port defaults to 443
#   ./scripts/probe-destination.sh <host[:port]> --connect   also open one TCP connection to the checked address and close it
#   --any-site                                               check as if any public site is allowed, not only Google and KAYAK
# It never sends a request. Lookups use Docker's resolver, as the relay container does.
docker run --rm -e NPM_CONFIG_UPDATE_NOTIFIER=false -v "$(pwd):/app" -w /app node:24-bookworm-slim npx tsx scripts/probes/destinationProbe.ts "$@"
