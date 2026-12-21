# OpenFareScraper-Proxy Changelog

*Last updated: 2026-12-21*  
*Current Version: v0.1.1*

## Changelog

### Release v0.1.1
- Added an admin gate (`src/admin/gate.ts`, bundled to `dist/admin-gate.cjs`) on `ADMIN_PORT`. It accepts connections from loopback, private (`10/8`, `172.16/12`, `192.168/16`), shared (`100.64/10`), link-local and IPv6 unique-local addresses only, and answers others with 403. Next.js now listens on `127.0.0.1:4199` (`ADMIN_INTERNAL_PORT`) and is reached only through the gate.
- The gate replaces any `X-Forwarded-*`, `X-Real-IP` and `Forwarded` headers from the browser with the checked client address, so the admin server can trust them.
- Added `TRUST_PROXY`. When `true`, a reverse proxy on a local address can pass the client address, protocol and host. The client address is taken from the rightmost `X-Forwarded-For` entry and must also be local.
- The entrypoint supervises the gate as well. If the gate or the admin server exits, the container exits.
- Added the admin sign-in: a username (default `admin`) and password set on first start, hashed with `scrypt`. Passwords need 10 to 128 characters, with an uppercase letter, a lowercase letter, and a number or symbol.
- Sessions use a random token in an `HttpOnly`, `SameSite=Lax` cookie (`ofsp_admin_session`) for 30 days. Only the token's SHA-256 hash is stored. The cookie is `Secure` when served over HTTPS through a trusted proxy.
- Failed sign-ins lock out the client address after 4 attempts, for 30 seconds, doubling up to 15 minutes.
- Added `GET` and `POST /api/auth` for setup, sign-in and sign-out, with same-origin and JSON checks and a 4 KB body limit.
- Added `dist/reset-password.cjs`, run with `docker exec -it openfarescraper-proxy node dist/reset-password.cjs`. It replaces the password, signs out every session and clears lockouts.
- Added the `auth_config`, `admin_sessions` and `login_attempts` tables.
- Replaced the placeholder page with one page that shows password setup, sign-in, or the signed-in view, styled like FlightSentry and OpenFareScraper with Tailwind CSS v4 and `lucide-react`. The logo and favicons are copied from OpenFareScraper for now.
- The `Dockerfile` copies the whole `dist/` folder and `public/`.
- Added unit tests for the access check, gate, passwords, sessions, lockout, request checks, sign-in actions and password reset.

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
