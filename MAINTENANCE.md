# OpenFareScraper-Proxy Maintenance Runbook

OpenFareScraper-Proxy uses a **Docker-only** maintenance workflow pinned to **Node.js 24 LTS** (`node:24-bookworm-slim`). Do not run `npm install` or `npm test` directly on the host machine. Always use the helper scripts under `scripts/`.

The container runs three processes, started and supervised by `docker-entrypoint.sh`:

- **Admin gate** (`dist/admin-gate.cjs`, bundled by esbuild from `src/admin/main.ts`) on `ADMIN_PORT` (default `4100`). It checks each connection's address and forwards allowed requests to the admin server. If it exits, the container exits and Docker's restart policy starts it again.
- **Admin server** (Next.js standalone, `server.js`) on `127.0.0.1:${ADMIN_INTERNAL_PORT}` (default `4199`), reachable only through the gate. If it exits, the container exits.
- **Relay** (`dist/relay.cjs`, bundled by esbuild from `src/relay/main.ts`) on `RELAY_PORT` (default `4101`), TLS 1.3 only. If it exits, the entrypoint restarts it after 5 seconds.

Both open the same SQLite database in WAL mode. The relay records a heartbeat every 10 seconds, and `GET /api/health` on the admin port returns `503` if the database fails or the relay has not reported for 30 seconds.

## Admin Access

The admin page is for the local network only. **Never forward port 4100 (`ADMIN_PORT`) to the internet.** Forward only the relay port.

- **Allowed addresses:** the gate accepts loopback, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `100.64.0.0/10` (CGNAT and VPNs such as Tailscale), `169.254.0.0/16`, `::1`, `fc00::/7` and `fe80::/10`, including IPv4-mapped IPv6 forms. Others get 403 and an `[AdminGate] Refused` log line.
- **Docker's userland proxy:** with it, every connection to a published port arrives from the Docker gateway (a private address). This is another reason the port must never be forwarded.
- **Forwarded headers:** the gate removes `X-Forwarded-*`, `X-Real-IP` and `Forwarded` from the browser and sets its own. The admin server trusts only these.

### HTTPS Through a Reverse Proxy

The admin page is served over plain HTTP. For HTTPS, put a reverse proxy on the local network in front of port 4100 and set `TRUST_PROXY=true`:

- The proxy must connect from a local address and set `X-Forwarded-For`, `X-Forwarded-Proto` and `X-Forwarded-Host`.
- The client address is the rightmost `X-Forwarded-For` entry, and it must also be local. The proxy must not make the admin page reachable from the internet.
- With `X-Forwarded-Proto: https`, the session cookie is marked `Secure`.

### Change or Reset the Admin Password

To change the username or password while signed in, use **Update Username & Password** under **Settings › Security**. It needs the current password, and signs out every other session. A wrong current password counts toward the sign-in lockout.

If the password is lost, reset it from the host:

```bash
docker exec -it openfarescraper-proxy node dist/reset-password.cjs
```

It shows the username, asks for the new password twice without echoing it, then signs out every session and clears sign-in lockouts. It switches to the `node` user itself, so the database files keep their owner. Without `-t`, it reads the password and confirmation as two lines from standard input. For development, use `openfarescraper-proxy-dev`.

Sign-ins lock the client address after 4 failures, for 30 seconds, doubling up to 15 minutes. A successful sign-in or a password reset clears it.

### Public IP Lookup

The admin page shows the public IPv4 address the relay's traffic leaves from. The relay looks it up when it starts and every 30 minutes, and the page looks it up when opened or when **Refresh IP** is pressed, at most once a minute.

- `PUBLIC_IP_LOOKUP=false` turns the lookup off. The relay then never contacts the service.
- `PUBLIC_IP_LOOKUP_URL` sets another service (default `https://api.ipify.org/?format=json`). It must be `https://` and answer with the address as plain text or as JSON such as `{"ip":"203.0.113.7"}`. An invalid value is shown on the admin page, and no lookup runs.
- Restart the container after changing either variable.

### Relay Certificate

The relay port uses a self-signed ECDSA P-256 certificate, valid for 10 years. The relay creates it on first start and keeps it, with its private key, in the `relay_certificate` table. The **Relay Certificate** card under **Settings › Security** shows the SHA-256 fingerprint and dates.

- **Replace Certificate** creates a new key and certificate. The relay loads it within 10 seconds, without a restart. It also removes every paired instance and any active pairing code, so every OpenFareScraper instance must pair again, so replace it only if the private key may have been exposed, such as a copied data volume.
- The private key stays in the database. It is never sent to the admin page or included in `GET /api/status`.
- Losing the data volume creates a new certificate on the next start, which also means pairing again.

### Pairing

**Pair an Instance** on the dashboard opens a modal that creates a one-time `ofsp1:` code for a named instance. The code holds the relay address, the relay's fingerprint and a secret. It is shown only in the browser tab that created it, expires after 15 minutes, works once and stops working after 5 wrong secrets. A new code replaces the last one.

- The relay address is what OpenFareScraper connects to, as `host:port`: the public IP address and relay port for a forwarded port, or the relay's VPN address.
- The relay trusts only paired client certificates, up to 10. Any other connection is closed straight after the TLS handshake, unless a code is active.
- Pairing requests are limited to 10 per source address every 10 minutes, in the relay's memory, so a relay restart clears the count.
- The relay logs `[Relay] Paired "<name>"` on success and `[Relay] Pairing refused from <address>: <reason>` otherwise.

### Allowed Sites

The **Allowed Sites** card under **Settings › Security** sets which sites paired instances can reach. The default, **Google & KAYAK Only**, uses the list in `src/config/flightSites.ts`. **Any Public Site** removes that limit. Local network addresses and ports other than 443 are refused with either choice.

- A change applies to the next connection. Changing back to **Google & KAYAK Only** closes every open connection within 2 seconds.
- Each refusal logs `[Relay]` with the instance name, the target and `site not allowed`, and is counted per day in the `blocked_domains` table for 30 days. The **Activity** page lists them under **Blocked Domains**.
- Ad, analytics, feedback and form autofill domains are expected there, such as `ad.doubleclick.net`, `www.googletagmanager.com` and `content-autofill.googleapis.com`. Searches work without them.
- If Google or KAYAK searches start failing through the relay only, look for a new domain in the refusals and test with **Any Public Site** before adding it to the list.

### Pause & Daily Limits

**Pause Relay** on the dashboard refuses new connections with `503` and closes open ones within 2 seconds. The relay stays paused after a restart. Pairing still works.

**Settings › Limits** sets daily limits on connections and data, across every paired instance. An empty field means no limit. Usage resets at midnight in the container's `TZ`.

- At the connection limit, new connections get `429` and open ones continue. At the data limit, open ones are closed too. `Retry-After` gives the seconds until midnight.
- Data is in decimal MB and counts each relayed byte twice, because it crosses the host's connection once to or from the site and once to or from OpenFareScraper. TLS and network overhead are not counted, so an internet provider's figure is slightly higher.
- The relay saves usage every 2 seconds to the `daily_usage` table, which keeps 30 days.
- The relay logs `[Relay] Not relaying: <reason>` when it stops, `[Relay] Relaying again.` when it resumes, and the reason for each refused connection.

### Activity History

The **Activity** page shows today, the last 7 days or the last 30 days. The relay saves these counts every 2 seconds, per day in the container's `TZ`:

- `instance_usage`: connections and data for each paired instance. A re-pair keeps the instance's history, and a revoked instance stays listed until its history expires.
- `reached_domains`: connections and data for each hostname, up to 500 hostnames a day. Full URLs are never recorded, and the relay cannot see them.
- `refused_connections`: refused `CONNECT` requests by reason.
- Days older than 30 are deleted when the relay starts and once a day, including from `daily_usage` and `blocked_domains`.

### Update Checks & Announcements

The relay reads `package.json` and `.github/announcements.json` from the GitHub `main` branch every 24 hours, or an hour after a failed check. The setting and **Check Now** are under **Settings › General**. A failed check logs `[Relay] Update check failed`, and the card shows the reason.

- Relays see a new version as soon as `main` has it, which is before its Docker image has finished building.
- To publish an announcement, add an entry with `"active": true` and a new `id` to `.github/announcements.json` and push it to `main`. No release is needed. A dismissed `id` stays dismissed.
- `maxVersion` limits an entry to that version and older ones, and `expiresAt` ends it at a date.
- `"security": true` with a `maxVersion` makes a notice that cannot be dismissed. Set `maxVersion` to the last affected version, so that it disappears after updating. Without a `maxVersion` it can be dismissed like any other.
- `message` supports `**bold**`, `*italic*`, `` `code` `` and `[links](https://example.com)`.
- The whole file is refused if any entry is not valid, and relays keep the last valid one. `tests/announcements.test.ts` checks the file, so run the tests before pushing it.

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

The development instance runs beside production on ports `4110` (admin) and `4111` (relay), with its own database in `data-dev/` (`docker-compose.dev.yml`). It does not read `.env`, apart from `TZ`, `PUBLIC_IP_LOOKUP` and `PUBLIC_IP_LOOKUP_URL`.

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
2. A smoke test for `amd64` and `arm64`, each on a native runner: start the container, check `GET /api/health` reports the relay running, check the relay port refuses `CONNECT` over TLS without a paired client certificate and gives no answer over plain HTTP, and scan the logs for startup errors.
3. Build the `amd64` and `arm64` images on native runners and push each to Docker Hub by digest.
4. Join them into one multi-arch image, `thebronway/openfarescraper-proxy`, tagged with the version and `latest`.

Every job has a time limit of 15 to 30 minutes.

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
Without a paired client certificate, the relay closes the connection straight after the TLS handshake. The relay's certificate is self-signed, so these commands skip curl's certificate check. Both should report `000` while no pairing code is active:

```bash
curl -s -o /dev/null -w "%{http_connect}\n" --proxy-insecure -x https://127.0.0.1:4101 https://example.com
curl -sk -o /dev/null -w "%{http_code}\n" https://127.0.0.1:4101/
```

Plain HTTP gets no answer:

```bash
curl -sS -m 5 http://127.0.0.1:4101/
```

### Probe Pairing
`scripts/probe-pairing.sh` acts as OpenFareScraper. It pairs with a code, then checks that a plain request with its certificate gets `405` (the relay accepts only `CONNECT`) and that a connection without one is closed. It uses the host network, so `127.0.0.1:4111` reaches the development relay:

```bash
./scripts/probe-pairing.sh '<ofsp1:code>' --address 127.0.0.1:4111   # pair, then check
./scripts/probe-pairing.sh                                            # check the relay paired last
./scripts/probe-pairing.sh --hold --address 127.0.0.1:4111            # hold a paired connection until a revoke or re-pair closes it
```

`--address` overrides the address in the code. The probe keeps its key and the paired relay in `.probe/`. Delete that folder to start as a new instance. A probe that is already paired gets `405` from `/pair`, so delete the folder before pairing it again. For a re-pair, delete only `.probe/identity.json`, so the probe pairs with a new certificate.

### Probe Relay Traffic
`scripts/probe-relay.sh` uses the pairing saved by `probe-pairing.sh`. It loads `api.ipify.org` and `www.google.com` through the relay, then checks that `example.com`, local addresses, port 80 and plain HTTP are refused. The `example.com` check fails while the relay is set to **Any Public Site**. These are live requests from the relay's connection:

```bash
./scripts/probe-relay.sh --address 127.0.0.1:4111            # run the checks
./scripts/probe-relay.sh --hold 3 --address 127.0.0.1:4111   # keep 3 tunnels open until the relay closes them
```

### Probe Browser Searches
`scripts/probe-browser-bridge.sh` lets OpenFareScraper's browser probes search through the development relay, using the same pairing. It runs until Ctrl+C and prints each host the browser asks for. The bridge has no sign-in, so it publishes no port, and only containers on the `ofsp-probe` Docker network can reach it. The script's comments show the probe command to run in `openfarescraper/`.

These are real searches from the relay's connection. KAYAK often shows an anti-bot challenge to a new browser profile, with or without the relay, so a challenge there does not mean the relay is at fault. Remove the network afterwards with `docker network rm ofsp-probe`.

### Probe Destination Rules
`scripts/probe-destination.sh` checks a destination against the relay's rules and reports the address it resolved to, or why it was refused. The port defaults to 443. It applies the **Google & KAYAK Only** list unless given `--any-site`, whatever the relay is set to. `--connect` also opens one TCP connection to the checked address and closes it, without sending a request:

```bash
./scripts/probe-destination.sh www.google.com             # Allowed www.google.com:443: would connect to ...
./scripts/probe-destination.sh example.com                # Refused example.com:443: site not allowed
./scripts/probe-destination.sh 192.168.1.1 --any-site     # Refused 192.168.1.1:443: private network (192.168.1.1)
./scripts/probe-destination.sh www.google.com --connect   # opens and closes one connection
```

### Check the Relay Certificate
The fingerprint should match the admin page's Relay Certificate card:

```bash
echo | openssl s_client -connect 127.0.0.1:4101 2>/dev/null | openssl x509 -noout -fingerprint -sha256 -dates
docker logs openfarescraper-proxy 2>&1 | grep 'TLS certificate'
```

The relay logs `Created a TLS certificate` on first start and `Loaded the TLS certificate` after that. A replacement logs `[Admin] Replaced the relay TLS certificate`, then `[Relay] Loaded the replaced TLS certificate` within 10 seconds.

### Check the Public IP Lookup
```bash
docker logs openfarescraper-proxy 2>&1 | grep 'Public IP'
```

A failed lookup logs `[Relay] Public IP lookup failed`. The admin page shows the error.

### Watch Process Restarts
```bash
docker logs -f openfarescraper-proxy 2>&1 | grep -E '\[(Entrypoint|Relay|AdminGate|Admin|Auth)\]'
```

## Data Notes

- The database is `/app/data/openfarescraper-proxy.db` (override with `DATABASE_PATH`), in the `./data` volume (`./data-dev` for development).
- It holds process heartbeats, the admin username and password hash, sessions (token hashes only), failed sign-in records, the last public IP lookup, the last update check and dismissed announcements, admin page settings, daily usage per instance and per domain, refused connection and blocked domain counts, the relay's TLS private key and certificate, the relay address, paired instances' client certificates (no keys) and the active pairing code's secret hash. Back up the data volume, and keep the backup private, since it holds the private key.
