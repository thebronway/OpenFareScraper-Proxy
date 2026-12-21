# OpenFareScraper-Proxy Changelog

*Last updated: 2026-12-21*  
*Current Version: v0.1.0*

## Changelog

### Release v0.1.0
- Added the project setup: TypeScript, Next.js 16, React 19, SQLite through `better-sqlite3` in WAL mode, Zod and Vitest, on Node.js 24 (`node:24-bookworm-slim`).
- The container runs two processes, started by `docker-entrypoint.sh` as the non-root `node` user: the Next.js admin server on port 4100 and the relay, bundled with esbuild to `dist/relay.cjs`, on port 4101. The relay is restarted 5 seconds after it exits. If the admin server exits, the container exits.
- The relay forwards no traffic yet. It answers every request, including `CONNECT`, with `501 Not Implemented` and closes the connection (`src/relay/server.ts`).
- Added `GET /api/health` on the admin port, reporting the version and the relay's state. The relay records a heartbeat in SQLite every 10 seconds, and the endpoint returns 503 when the database fails or the relay has not reported for 30 seconds (`src/services/health.ts`).
- The admin page is a placeholder showing the version.
- Added a multi-stage `Dockerfile`, `docker-compose.yml`, and `docker-compose.dev.yml` for the development instance (`openfarescraper-proxy-dev`, ports 4110 and 4111, data in `data-dev/`). The image includes `better-sqlite3`'s prebuilt binaries for every architecture.
- Added `scripts/test.sh`, `scripts/build.sh`, `scripts/build-dev.sh` and `scripts/sync-lockfile.sh`, and `MAINTENANCE.md`.
- Added `.github/workflows/docker-publish.yml`: on each `vX.Y.Z` tag, runs the tests, smoke-tests the container on `amd64` and `arm64`, then pushes multi-arch images to Docker Hub as `thebronway/openfarescraper-proxy`. Added `.github/dependabot.yml` for monthly npm, Docker and GitHub Actions updates.
- Added unit tests in `tests/env.test.ts`, `tests/database.test.ts`, `tests/health.test.ts` and `tests/relayServer.test.ts`.
