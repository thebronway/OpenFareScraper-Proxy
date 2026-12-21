#!/bin/sh
set -e

# Explicitly synchronize package-lock.json with package.json using the configured container runtime
docker run --rm -v "$(pwd):/app" -w /app node:24-bookworm-slim npm install --package-lock-only
