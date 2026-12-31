# OpenFareScraper-Proxy Changelog

*Last updated: 2026-12-31*  
*Current Version: v0.1.13*

## Changelog

### Release v0.1.13
- The relay checks GitHub for a newer version and for announcements when it starts and every 24 hours, even when nobody opens the admin page. A restart does not repeat a check made in the last 24 hours. After a failed check it keeps the last result and tries again in an hour. The check reads `package.json` and `.github/announcements.json` from the `main` branch.
- **An existing relay starts these checks when it is updated.** They can be turned off under **Settings › General**.
- Added the **Check GitHub for updates & announcements every 24 hours** setting to the Application Version card, with when it last checked, the latest version on GitHub, the reason if the last check failed, and a **Check Now** button, which works with the setting off.
- When an update is available, the version pill on the card and in the footer turns amber, or rose for a major version, and the card shows an **Update available** pill. The footer pill now links to **Settings › General**. The login page does not show whether an update is available.
- Added banners below the navbar on every page except login. An update can be dismissed for 24 hours or until the next version, and announcements one at a time. An announcement can be limited to versions up to `maxVersion` and can expire.
- Security notices cannot be dismissed and disappear after updating. The roadmap planned for every announcement to be dismissible. This follows FlightSentry instead.
- Added `GET` and `POST /api/updates`, with the `checkNow`, `dismissUpdate` and `dismissAnnouncement` actions. `POST /api/settings` adds the `setUpdateChecks` action (`enabled`), and the settings now include `updateChecks`.
- Added the `update_check` table and the `admin_settings.update_checks` column, which are added on start to a database made by an earlier version.
- Added unit tests for the check and its timing, failed and partly failed checks, download limits, announcement rules, dismissing, the setting, the API, the version pill and message formatting.

### Release v0.1.12
- Added an **Activity** page at `/activity`, with a navbar link, showing today, the last 7 days or the last 30 days: total connections, data and refusals, use per paired instance, domains reached, refused connections by reason, and blocked domains. The domain cards list the top 50. A revoked instance stays listed as **no longer paired**.
- The relay records connections and data per day for each paired instance and each domain, and counts refused connections by reason. Domains are stored as hostnames only, up to 500 a day. The relay saves the counts every 2 seconds, and a re-paired instance keeps its history.
- Instances, domains reached and refusals are recorded from this version on. The totals and blocked domains include days recorded by earlier versions.
- History older than 30 days is deleted when the relay starts and once a day, even when the relay is not used. This includes the daily totals and blocked domains, which were cleaned up only when something new was recorded.
- Added the `instance_usage`, `reached_domains` and `refused_connections` tables, which are added on start to a database made by an earlier version.
- Looked into Google Flights searches that returned no flights through the relay on 2026-12-30. The relay does not appear to be the cause, and it was not changed for this. In six spaced-out BOS–LAX searches, both through the relay and both direct ones returned 14 flights, and one of two through a plain proxy returned none. That page loaded completely, but Google's page reported an internal error (`status 13`). OpenFareScraper's logs show the same symptoms on direct connections, and its v0.7.19 is planned to retry sooner.
- Added unit tests for recording, midnight, re-paired and revoked instances, failed writes, the daily domain cap, deleting old history, the ranges, the reason labels and returning to the page after sign-in.

### Release v0.1.11
- Added **Pause Relay** and **Resume Relay** to the Relay Status card. While paused, new connections get `503` and open ones are closed within 2 seconds. The relay stays paused after a restart, and pairing still works.
- Added optional daily limits on connections and data, across every paired instance, under a new **Settings › Limits** tab. Both are off by default, and an empty field means no limit.
- At the connection limit, new connections get `429` and open ones continue. At the data limit, open ones are also closed within 2 seconds, so usage can go slightly over. The answer names the limit, and `Retry-After` gives the seconds until midnight in the container's `TZ`, when usage resets.
- Data counts both directions of the host's connection: to and from the sites, and to and from OpenFareScraper. Each relayed byte therefore counts twice. Only connections that open are counted.
- Added a **Usage Today** card to the dashboard, with connections, data, a bar for each limit that is set, and a notice when a limit is reached.
- The suggested limits are 7,500 connections and 3,000 MB a day. Test searches used up to 8 connections and 2.8 MB for Google Flights, and 33 connections and 12.2 MB for a KAYAK search that ended at its anti-bot check. At OpenFareScraper's default 150 Google and 100 KAYAK searches a day, that is about 4,500 connections and 1.6 GB.
- If the relay cannot read the pause switch and limits, it keeps the last ones it read. If it has not read any, it refuses connections with `503`.
- `POST /api/settings` adds the `setPaused` action (`paused`) and the `setDailyLimits` action (`connections` and `dataMb`, `null` for no limit), and the settings now include `paused` and `dailyLimits`. `GET /api/status` adds `usage`, with the pause state, limits, today's use, the limit reached and the reset time.
- Added the `daily_usage` table, which the relay saves every 2 seconds and keeps for 30 days, and the `paused`, `daily_connection_limit` and `daily_data_limit_mb` columns in `admin_settings`. The columns are added on start to a database made by an earlier version.
- Added unit tests for pausing, both limits, connections that arrive together, midnight, restarts, unreadable settings, the refusal answers, the new actions and columns, the status fields and data formatting.

### Release v0.1.10
- The relay now reaches only Google and KAYAK by default: `google.com`, `gstatic.com`, `kayak.com`, `r9cdn.net` and `forter.com` (the anti-fraud service KAYAK's pages load) with their subdomains, 186 Google and 45 KAYAK country domains with theirs, and exactly `fonts.googleapis.com` and `api.ipify.org`. Any other site gets `403` before its hostname is looked up, and so does a bare IP address.
- Added an **Allowed Sites** card under **Settings › Security**, with **Google & KAYAK Only** and **Any Public Site**, and the list of allowed domains. Choosing **Any Public Site** asks for confirmation. A change applies to the next connection, and changing back closes every open connection within 2 seconds. Local network addresses and ports other than 443 are refused with either choice.
- An existing relay changes to **Google & KAYAK Only** when it is updated. If the relay cannot read the setting, it uses the same default.
- The relay counts blocked domains per day in the new `blocked_domains` table, up to 500 a day, and keeps them for 30 days. The admin page does not show them yet. v0.1.12 adds that.
- Tuned the list on the development instance with live OpenFareScraper searches. A Google Flights search returned the same number of flights with and without the relay, and a KAYAK search through the relay returned 30 flights. Ad, analytics, feedback and form autofill domains that the pages also ask for stay blocked.
- `POST /api/settings` adds the `setSiteAccess` action (`siteAccess`: `flight_sites` or `any_public`), and the settings now include `siteAccess`. Added the `admin_settings.site_access` column, which is added on start to a database made by an earlier version.
- The publish workflow builds and smoke-tests `arm64` on native `ubuntu-24.04-arm` runners instead of under QEMU. Each architecture is pushed by digest, then joined into one image under the release tags. Every job has a time limit of 15 to 30 minutes.
- `scripts/probe-relay.sh` checks that `example.com` is refused, and `probe-destination.sh` applies the default list unless given `--any-site`. Added `scripts/probe-browser-bridge.sh`, which lets OpenFareScraper's browser probes search through the development relay.
- Added unit tests for the allowed list and lookalike domains, the setting and its default, blocked domain counts and their limits, closing connections when changing back, the new action and column, and the refusal message.

### Release v0.1.9
- The relay forwards traffic. A paired connection may send one `CONNECT host:443` request, which the destination rules from v0.1.7 check: the hostname is looked up at the relay, IPv4 only, and the relay connects to the checked address. It answers `200 Connection Established` and copies bytes both ways, including any sent straight after the request. When either side closes or errors, both are closed.
- A refused `CONNECT` gets a plain-text reason: `400` for a malformed target, `403` for a port other than 443, an IPv6 literal or a blocked address, `502` when the lookup or connection fails, and `504` when the connection times out after 10 seconds. Each refusal is logged with the instance name, target and reason. Successful tunnels are not logged.
- Any other request from a paired connection, including plain `http://` requests, gets `405` with `Allow: CONNECT`. A WebSocket upgrade gets `405` on a paired connection and `404` on a pairing connection, instead of `501`.
- Each paired instance can have up to 64 tunnels open, and gets `429` beyond that. Chromium opens at most 32 connections per proxy. The roadmap did not plan this cap. v0.1.11 adds limits the host can set.
- A paired connection that sends no request within 10 seconds gets `408`. A tunnel with no traffic in either direction for 5 minutes is closed.
- Revoking or re-pairing an instance, or replacing the relay certificate, also closes the destination side of its tunnels. Stopping the relay closes open tunnels, which the HTTP server's `closeAllConnections()` does not reach.
- The Relay Status card has an **Open Connections** tile with the total and how many instances have tunnels open, and each paired instance shows how many it has open. Both show only while the relay is running. The tiles are in 1, 2 or 4 columns depending on width.
- In `GET /api/status`, `relay.openConnections` and each paired instance's `openConnections` are the open tunnels, or `null` when the relay is not running.
- Added the `relay_connections` table. The relay clears it on start and writes the counts when they change, checking every 2 seconds.
- Added `scripts/probe-relay.sh`, which uses the pairing probe's saved certificate. It loads `api.ipify.org` and reports the public IP address seen, loads `https://www.google.com/` and reports the status and size, and checks that a loopback address, a private address, port 80 and a plain HTTP request are refused. `--hold [n]` keeps n tunnels open until the relay closes them. `probe-pairing.sh` now expects `405` from a paired connection. Its shared state code moved to `scripts/probes/probeState.ts`.
- Added unit tests for tunnelling, each refusal status, the logged refusal, closing on either side, both timeouts, the cap, the counts, closing tunnels when trust is withdrawn and while connecting, the counts table and its writer, and the status fields. The proxy-chain test now opens a tunnel through the relay instead of expecting `501`.

### Release v0.1.8
- Split the admin page into a dashboard at `/dashboard` and a settings page at `/settings/[tab]`, as in FlightSentry and OpenFareScraper. Sign-in and first-start password setup moved to `/login`. `/` goes to `/dashboard` when signed in and to `/login` when not.
- A signed-out visit to a page goes to `/login?next=<page>`, and back to that page after sign-in. `next` accepts only `/dashboard`, `/settings` and pages below them, and refuses backslashes and control characters. Anything else goes to the dashboard.
- Sign-out goes to `/login`. When a session has ended, a status check or save goes to `/login` instead of reloading the page.
- The navbar has **Dashboard** and **Settings** links, highlighted on the current page. The logo links to `/dashboard`.
- The dashboard has Relay Status and Paired Instances. **Pair an Instance** is now a button on Paired Instances that opens a modal, and **Re-pair** opens the same modal for that instance. While a new code is shown, the modal shows only the code, the countdown, **Cancel Code** and **Done**. Closing it keeps the code valid, and the button changes to **Show Pairing Code** to reopen it. The modal closes when the instance pairs. The dashboard keeps checking status while it is open.
- Settings has **General** (Application Version, and Application Timezone & Environment Time) and **Security** (Relay Certificate, and Update Username & Password) tabs. `/settings` goes to `/settings/general`, and an unknown tab goes to General. Switching tabs changes the URL without reloading the page. The roadmap planned Application Version on the dashboard. It is under General, as in FlightSentry and OpenFareScraper.
- Moved the admin components from `src/components/admin/` to `dashboard/` and `settings/`, following the design guide's layout.
- Added unit tests for the `next` check, the sign-in path and the settings tab names.

### Release v0.1.7
- Added destination rules, in `src/relay/destinations/`. The relay does not use them yet: paired connections still get `501`. v0.1.9 Relay Traffic applies them to every `CONNECT` request.
- Refused addresses, with `net.BlockList`: IPv4 "this network", private, shared address space (CGNAT), loopback, link-local, reserved, documentation, 6to4 relay, benchmarking, multicast and broadcast ranges; IPv6 unspecified, loopback, NAT64, discard, `2001::/23`, documentation, 6to4, unique-local, link-local, site-local and multicast ranges; and the cloud metadata addresses `169.254.169.254`, `192.0.0.192`, `100.100.100.200` and `fd00:ec2::254`. IPv4-mapped IPv6 addresses are checked by the IPv4 rules. Each refusal has a reason.
- A `CONNECT` target must be `host:443`. Other ports, IPv6 literals and malformed targets are refused.
- Hostnames are looked up at the relay, IPv4 only. If any answer is refused, the destination is refused, as a mix of public and local answers is a sign of a DNS rebinding attempt. The relay connects to the checked address, not the hostname, so a second lookup cannot change it. Forms such as `0x7f.1` and `2130706433` are refused, because the lookup turns them into `127.0.0.1`.
- Connections to a destination time out after 10 seconds.
- Added `scripts/probe-destination.sh`, which reports whether a destination is allowed and the address it resolved to, or why it was refused. `--connect` opens one TCP connection and closes it.
- Added a destination rules paragraph to the README's "How the Relay Is Secured" section.
- Added unit tests for each refused range and its edges, IPv4-mapped addresses, public addresses, target parsing, ports, mixed and local DNS answers, connecting to the checked address, failed connections and the timeout.

### Release v0.1.6
- Added **Revoke** for each paired instance, behind a confirmation dialog. It removes the instance's certificate, along with any re-pair code for it. New connections with that certificate are refused straight away, and open ones are closed within 2 seconds. Other instances keep working.
- Added **Re-pair**, which creates a code for an existing instance. The certificate that pairs with it replaces the instance's certificate, keeping its name. The old certificate works until then, and its open connections are closed after. A re-pair code works when the relay already has 10 instances. A certificate already paired to another instance is refused.
- The relay records when each instance last connected, writing at most once a minute per instance.
- The relay checks for a replaced certificate and changes to paired instances every 2 seconds, instead of on the 10-second heartbeat. Replacing the certificate now also closes every open paired connection.
- Client certificates are now trusted by SHA-256 fingerprint only, and refused once expired. In v0.1.5 the relay also listed them in its TLS trusted list. OpenSSL finds trusted certificates by subject name, so a second certificate with the same name as a paired one was refused. The handshake still proves the client holds the certificate's private key.
- **Paired Instances** shows each instance on one row: its name, when it last connected, a shortened fingerprint, and **Re-pair** and **Revoke** buttons. Hovering over a row shows the paired date, certificate expiry and full fingerprint.
- **Pair an Instance** is now the instance name and **Create Pairing Code**. The address OpenFareScraper connects to is shown below, with **Change** to edit it. The hint mentions DDNS names, which were already accepted.
- **Copy** now works over plain HTTP, using the browser's `execCommand('copy')`, which is deprecated but still supported. The text is selected only if that fails.
- `POST /api/pairing` adds the `createRepairCode` (`instanceId`, `address`) and `revokeInstance` (`instanceId`) actions. In `GET /api/status`, paired instances now include `id` and `lastConnectedAt`, and the code includes `repair`.
- Added the `paired_instances.last_connected_at` and `pairing_code.replaces_instance_id` columns. They are added on start to a database made by an earlier version.
- `scripts/probe-pairing.sh --hold` keeps a paired connection open and reports when the relay closes it.
- Added unit tests for adding the columns, revoking, re-pairing, closing open connections, two certificates with the same name, expired certificates, recording the last connection, the new actions and status fields, the shortened fingerprint, the last-connected text and copying.

### Release v0.1.5
- Added pairing codes. **Create Pairing Code** on the admin page takes an instance name and the address OpenFareScraper uses to reach the relay, and returns one `ofsp1:` string holding that address, the relay's certificate fingerprint and a one-time secret. The code is shown once and only the secret's SHA-256 hash is kept. It expires after 15 minutes, works once, stops working after 5 wrong secrets, and is replaced by the next code. **Cancel Code** ends it early.
- The address field starts as the public IP address and relay port. The roadmap planned the detected local IP address, but in a bridge-networked container that is a Docker-internal address OpenFareScraper cannot reach. The address is saved with each code.
- The relay port asks every client for a certificate and trusts only paired ones, checked by the TLS trusted list and by fingerprint. A connection without one is closed straight after the TLS handshake, without an answer. While a code is active, such a connection may send one `POST /pair` with `{"secret": "..."}`, presenting the new client certificate in the handshake, which proves it holds the private key. Every other request on it gets `404`, and `CONNECT` gets `403`.
- The roadmap planned refusing unknown clients during the handshake. Pairing on the same port needs the handshake to finish first, and the alternatives were a second port or an undocumented server setting.
- A client certificate must be self-signed ECDSA P-256 and currently valid. Up to 10 instances can be paired, each with its own name (unique, ignoring case) and certificate. Pairing requests are limited to 10 per source address every 10 minutes, answered with `429` and `Retry-After`.
- The relay reloads its trusted list with `server.setSecureContext()` straight after a pairing, and on each heartbeat when the list changes. Paired connections still get `501`: the relay forwards nothing yet.
- Replacing the relay certificate now also removes every paired instance and any active code, since they pin the old fingerprint.
- Added **Paired Instances** (name, client certificate fingerprint, paired date and certificate expiry, with "N of 10") and **Pair an Instance** cards. The page checks status every 3 seconds while a code is active, and shows a message when an instance pairs.
- The Relay Status card's **Version** tile is now **Paired Instances**, with the active code's expiry. The version stays on the Application Version card.
- Added `POST /api/pairing`, for signed-in sessions only, with the actions `createCode` (`instanceName`, `address`) and `cancelCode`, and the same same-origin and JSON checks and 4 KB body limit as `/api/status`. `GET /api/status` now includes `pairing`: paired instances, the saved and suggested address, and the latest code without its secret.
- Added the `paired_instances`, `pairing_code` and `relay_endpoint` tables.
- Added `scripts/probe-pairing.sh`, which acts as OpenFareScraper: it pairs with a code, then checks that the paired certificate gets `501` and a connection without one is closed. Its key is kept in `.probe/`, which git and Docker ignore.
- The publish workflow's smoke test now expects no answer over TLS without a paired client certificate.
- Added unit tests for the code format, code storage and redeeming, client certificate checks, address and name rules, the rate limit, pairing over the relay port, trusted-list reload, the pairing actions and route, and the countdown.

### Release v0.1.4
- The relay port accepts TLS 1.3 only. On first start the relay creates a self-signed certificate (ECDSA P-256, SHA-256, `CN=OpenFareScraper-Proxy`, valid 10 years, starting an hour early to allow for clock differences) with `@peculiar/x509` and `reflect-metadata`, and keeps it in the database. It still answers every request with `501`. Plain HTTP connections to the relay port get no answer.
- Added the `relay_certificate` table, holding the private key, certificate, SHA-256 fingerprint and dates.
- The relay reloads the certificate with `server.setSecureContext()` within 10 seconds of a change, without a restart. Open connections keep the old one until they close.
- Added a **Relay Certificate** card to the admin page: the SHA-256 fingerprint with a **Copy** button, and the created and expiry dates. Over plain HTTP, where browsers block the clipboard, Copy selects the fingerprint instead.
- Added **Replace Certificate**, behind a confirmation dialog that warns every paired instance must pair again. The dialog uses OpenFareScraper's `ModalShell`.
- Added `POST /api/certificate`, for signed-in sessions only, taking `{"action": "replace"}`, with the same same-origin and JSON checks and 4 KB body limit as `/api/status`. `GET /api/status` now includes the certificate's fingerprint and dates, never the key.
- Confirmed that OpenFareScraper's proxy forwarder (`proxy-chain` 3) can reach the relay through its own `https.Agent`, pinning the relay's fingerprint and sending a client certificate. `proxy-chain` is a development dependency, used by this test only.
- The publish workflow's smoke test checks the `501` over TLS and checks that plain HTTP gets no answer.
- Added a "How the Relay Is Secured" section to the README.
- Added unit tests for certificate creation, storage, replacement and reload, the TLS relay, the certificate action and route, and the `proxy-chain` connection.

### Release v0.1.3
- The admin page heading is now **Dashboard**, without the helper text.
- Added an **Application Version** card, laid out like OpenFareScraper's: the version pill and links to the website, release notes and Docker Hub, then a **Documentation, Help & Support** row with the developer's website, Report An Issue and Support OpenFareScraper-Proxy.
- The version pill turns amber for a minor or patch update and rose for a major one, as in FlightSentry and OpenFareScraper. Nothing passes it a latest version until the update check in v0.1.12, so it stays grey. Added `src/utils/semver.ts`, copied from OpenFareScraper.
- Added an **Application Timezone & Environment Time** card: the container's `TZ`, a clock that ticks every second, and a 12-hour or 24-hour display choice. Every time on the page follows the choice.
- Added `GET` and `POST /api/settings`, for signed-in sessions only. `POST` takes `{"action": "setTimeFormat", "timeFormat": "12h" | "24h"}`, with the same-origin and JSON checks and 4 KB body limit as `/api/status`.
- Added the `admin_settings` table. The time format defaults to 12-hour.
- Removed the GitHub link from the footer. GitHub is reached through Release Notes and Report An Issue.
- Added unit tests for the settings table, action and route, 24-hour times, the clock, version comparison and the version pill's title.

### Release v0.1.2
- The admin page shows a Relay Status card: the version, the relay's state (running, not responding or not started), its uptime and start time, and the public IPv4 address with when it was checked and which service answered. A failed lookup shows the error, and the last address found is kept.
- The relay looks up the public IP address when it starts and every 30 minutes. Opening the page or pressing **Refresh IP** looks it up as well. Lookups are at least 60 seconds apart, shared between the admin server and the relay through SQLite.
- Lookups use `https://api.ipify.org/?format=json` by default, over IPv4 only, with a 10-second timeout, a 1 KB response limit and no redirects. The service may answer in plain text or JSON (`{"ip": "..."}`).
- Added `PUBLIC_IP_LOOKUP`, on by default. `false`, `0`, `off` or `no` turns the lookup off, and the relay then never contacts the service. Added `PUBLIC_IP_LOOKUP_URL` to use another service, which must be `https://` with no username or password. An invalid value is shown on the admin page and no lookup runs.
- Added an **Update Username & Password** card to the admin page, modelled on FlightSentry's. It needs the current password and a new password that meets the setup rules, and the username follows the setup rules too.
- Added the `updateCredentials` action to `POST /api/auth`. It needs a signed-in session. A wrong current password counts toward the sign-in lockout. A change keeps the current session, signs out every other session and clears the address's failed attempts.
- Added `GET` and `POST /api/status`, for signed-in sessions only. `POST` takes `{"action": "refreshPublicIp"}`, with the same-origin and JSON checks and 4 KB body limit as `/api/auth`.
- The page reads the status every 30 seconds while the tab is visible. Times are shown in the container's `TZ`.
- Added the `public_ip_status` table.
- Results show as toasts, using OpenFareScraper's `FloatingToast` and `useToast`.
- `docker-compose.dev.yml` passes `PUBLIC_IP_LOOKUP` and `PUBLIC_IP_LOOKUP_URL` to the development instance.
- Added unit tests for the lookup, its settings, the refresh interval, the status report and actions, the status route, the page's formatting and the credentials change.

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
