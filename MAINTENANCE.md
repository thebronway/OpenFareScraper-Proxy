# OpenFareScraper-Proxy Maintenance Runbook

OpenFareScraper-Proxy uses a **Docker-only** maintenance workflow pinned to **Node.js 24 LTS** (`node:24-bookworm-slim`). Do not run `npm install` or `npm test` directly on the host machine. Always use the helper scripts under `scripts/`.

The container runs two processes, started and supervised by `docker-entrypoint.sh`:

- **Admin server** (Next.js standalone, `server.js`) on `ADMIN_PORT` (default `4100`). If it exits, the container exits and Docker's restart policy starts it again.
- **Relay** (`dist/relay.cjs`, bundled by esbuild from `src/relay/main.ts`) on `RELAY_PORT` (default `4101`). If it exits, the entrypoint restarts it after 5 seconds.

Both open the same SQLite database in WAL mode. The relay records a heartbeat every 10 seconds, and `GET /api/health` on the admin port returns `503` if the database fails or the relay has not reported for 30 seconds.

## Core Scripts

### 1. Synchronize `package-lock.json`
Run after any change to `package.json` (version bumps or dependency updates):

```bash
./scripts/sync-lockfile.sh
```

- Runs `npm install --package-lock-only` inside `node:24-bookworm-slim`.
- Keeps `package-lock.json` deterministic for `npm ci` in CI and the multi-stage `Dockerfile`.

### 2. Run Typecheck & Unit Tests
Run before every commit or container build:

```bash
./scripts/test.sh
```

- Detects lockfile hash changes and runs `npm ci` inside `node:24-bookworm-slim`, after installing `python3`, `make` and `g++` in that throwaway container (see [Native Modules](#native-modules)).
- Verifies strict lockfile parity (`npm ci --dry-run`), runs `npx tsc --noEmit --incremental false`, and executes the Vitest suite.

Run a single test file (add `-t "name"` for a single test):

```bash
docker run --rm -v "$(pwd):/app" -w /app node:24-bookworm-slim npx vitest run tests/<file>.test.ts
```

### 3. Build, Restart & Health-Check Production Container
Run to deploy local changes cleanly:

```bash
./scripts/build.sh
```

- Executes `./scripts/test.sh` first as a gate.
- Rebuilds the 3-stage production image and recreates the container via `docker compose up -d --build`.
- Polls `GET /api/health` on `127.0.0.1:${ADMIN_PORT:-4100}` until it returns `HTTP 200`.

## Development Instance

The development instance runs beside production on ports `4110` (admin) and `4111` (relay), with its own database in `data-dev/` (`docker-compose.dev.yml`). It does not read `.env`, apart from `TZ`.

- Run tests, rebuild, and restart development only:
  ```bash
  ./scripts/build-dev.sh
  ```
- Stop it (its data is kept):
  ```bash
  docker compose -f docker-compose.dev.yml down
  ```

A development instance on this host sends its traffic from this host's connection. Pair it with OpenFareScraper's development instance only. It tests that the relay works, not the remote site.

## Package Updates

Dependabot opens monthly pull requests for npm packages, the Docker base image and GitHub Actions (`.github/dependabot.yml`). For each update, or a manual one:

1. Change the version in `package.json`, then run `./scripts/sync-lockfile.sh`.
2. Run `./scripts/build-dev.sh` and check the development instance (see [Container Diagnostics](#container-diagnostics)).
3. Keep `@types/node` on the same major version as the Node.js runtime (24), not the newest major.
4. Keep the Node.js image the same in `Dockerfile`, `scripts/*.sh` and the workflow's `setup-node`. `node_modules` is bind-mounted into the test container and holds native modules built for that image.
5. After a Next.js major update, run a full build (`./scripts/build-dev.sh`). Next.js may rewrite `tsconfig.json` on its first build. Commit those changes so it does not rewrite the file on every build.

### Native Modules

`better-sqlite3` ships prebuilt binaries for Linux `x64` and `arm64` inside its npm package. npm still runs `node-gyp rebuild` on install because the package has a `binding.gyp`. That step finds the prebuilt binary and compiles nothing, but `node-gyp` needs Python and `make` to get that far. This is why the `Dockerfile` deps stage and `scripts/test.sh` install `python3`, `make` and `g++`.

Next.js's standalone output traces only the build platform's binary, so the `Dockerfile` copies the whole `better-sqlite3` package from the deps stage into the runtime image. The workflow's arm64 smoke test confirms the arm64 image loads its binary.

### npm Install-Script Warning

npm 11 warns that the install scripts for `better-sqlite3` and `esbuild` are "not yet covered by allowScripts". The scripts still run. If a future npm version blocks unapproved install scripts, review them with `npm install-scripts ls` (run in Docker) and approve these two packages.

## Publishing

`.github/workflows/docker-publish.yml` runs on each `vX.Y.Z` tag:

1. Typecheck, Vitest and a full build on Node 24.
2. A smoke test for `amd64` and `arm64` (under QEMU): start the container, check `GET /api/health` reports the relay running, check the relay port refuses `CONNECT` with `501`, and scan the logs for startup errors.
3. Build `amd64` and `arm64` images and push them to Docker Hub as `thebronway/openfarescraper-proxy`, tagged with the version and `latest`.

A manual run (**Actions → Build & Publish Multi-Arch Docker Image → Run workflow**) builds without pushing unless **Push multi-arch image to Docker Hub** is ticked. Pushing needs the `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` repository secrets.

## Container Diagnostics

### Verify Native Docker Healthcheck
```bash
docker inspect --format '{{.State.Health.Status}}' openfarescraper-proxy
```

### Check Health, Version and Relay Heartbeat
```bash
curl -sS http://127.0.0.1:4100/api/health
```

`relay.status` is `running`, `stale` (no heartbeat for 30 seconds) or `missing` (the relay has never started with this database).

### Check the Relay Refuses Traffic
This version relays nothing. Both commands should report `501`:

```bash
curl -sS -x http://127.0.0.1:4101 https://example.com
curl -sS -i http://127.0.0.1:4101/
```

### Watch Process Restarts
```bash
docker logs -f openfarescraper-proxy 2>&1 | grep -E '\[(Entrypoint|Relay)\]'
```

## Data Notes

- The database is `/app/data/openfarescraper-proxy.db` (override with `DATABASE_PATH`), in the `./data` volume (`./data-dev` for development).
- It holds only process heartbeats in this version. Later versions keep the relay's private key and paired instances here, so back up the data volume from then on.
