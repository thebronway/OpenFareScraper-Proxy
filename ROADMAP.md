# OpenFareScraper-Proxy Roadmap

*Last updated: 2026-12-21*  
*Current Version: not yet released*

## Overview
OpenFareScraper-Proxy is a small relay container that runs at another site, so OpenFareScraper's searches can use that site's internet connection. The browser stays in OpenFareScraper, and only its traffic passes through the relay. This document tracks the releases needed to build it. Each release is kept small, so it can be tested on its own before the next one starts.

OpenFareScraper connects to the relay, over a VPN or a forwarded port. A later release adds the reverse direction, where the relay connects to OpenFareScraper.

## Release Roadmap

### Release v0.1.0: Project Setup
- **Nothing to Build or Test Yet**
  - *Problem:* The project has no code, container or test tooling.
  - *Proposed Solution:*
    1. Create a TypeScript project with the same stack as OpenFareScraper: a Next.js admin page, SQLite through `better-sqlite3` in WAL mode, Zod and Vitest. Use Node 24 (`node:24-bookworm-slim`) and the current release of every package, including Next.js and React.
    2. Install packages and run every command through Docker only, never on the host. Create the lockfile with `scripts/sync-lockfile.sh`.
    3. Run two processes in one container, as FlightSentry does: the Next.js admin page on port 4100, and a separate relay process on port 4101, bundled with esbuild. `docker-entrypoint.sh` starts both and restarts the relay if it stops.
    4. Add a multi-stage Dockerfile that runs as a non-root user, `docker-compose.yml`, and `docker-compose.dev.yml` for the development instance (`openfarescraper-proxy-dev`, ports 4110 and 4111, data in `data-dev/`).
    5. Add `scripts/test.sh` (lockfile parity, `tsc`, Vitest), `scripts/build.sh`, `scripts/build-dev.sh` and `scripts/sync-lockfile.sh`, matching OpenFareScraper, and a `MAINTENANCE.md` covering package updates and diagnostics.
    6. Add a `/health` endpoint that reports the version.
    7. Add `.github/workflows/docker-publish.yml`, matching OpenFareScraper: on each `vX.Y.Z` tag, run the tests, start the container and check its health, then build `amd64` and `arm64` images and push them to Docker Hub as `thebronway/openfarescraper-proxy`. A manual run can build without pushing.
    8. Add `.github/dependabot.yml` for monthly npm, Docker and GitHub Actions updates, matching OpenFareScraper.

### Release v0.1.1: Admin Sign-In
- **The Host Needs a Private Admin Page**
  - *Problem:* The person hosting the relay needs a page to manage it, and nobody else should be able to open it.
  - *Proposed Solution:*
    1. Serve the admin page on its own port, separate from the relay port, so forwarding the relay port never exposes it.
    2. Accept admin connections from private and loopback addresses only, checked by the app. Add a `TRUST_PROXY` setting, as in OpenFareScraper, for use behind a reverse proxy. Document that port 4100 must not be forwarded.
    3. Serve the admin page over plain HTTP, as OpenFareScraper does, and document using a reverse proxy for HTTPS. Passkeys are left out, since browsers allow them only over HTTPS with a domain.
    4. Ask for an admin password on first start, store it hashed with `scrypt`, and use `HttpOnly` sessions.
    5. Rate-limit failed sign-ins.
    6. Add a password reset command run with `docker exec`, so only someone with access to the host can reset it.

### Release v0.1.2: Status Page
- **The Host Cannot See What the Relay Is Doing**
  - *Problem:* There is no way to check that the relay is running or which public IP address it uses.
  - *Proposed Solution:*
    1. Show the version, uptime and public IP address on the admin page.
    2. Look up the public IPv4 address with `api.ipify.org` by default, the service OpenFareScraper's connection test uses. The host can change the service or turn the lookup off.
    3. Refresh the public IP address on a timer and when the page is opened.

### Release v0.1.3: Encrypted Relay Port
- **Relay Traffic Must Be Encrypted**
  - *Problem:* Traffic between OpenFareScraper and the relay must not be readable or alterable in transit.
  - *Proposed Solution:*
    1. Generate a self-signed TLS certificate on first start, with an ECDSA P-256 key and 10-year validity, and keep it in the data volume. Choose the certificate library at the start of this release.
    2. Show the certificate fingerprint on the admin page, with a button to replace the certificate. Warn that replacing it means every paired instance must pair again.
    3. Confirm with a test that OpenFareScraper's proxy forwarder (`proxy-chain`) can connect to the relay through its own `https.Agent`, pinning the relay's fingerprint and sending a client certificate. If it cannot, decide how OpenFareScraper will connect before starting v0.1.4.

### Release v0.1.4: Pairing Codes
- **Connecting OpenFareScraper Needs a Safe, Simple Setup**
  - *Problem:* Copying addresses, secrets and fingerprints by hand is error-prone, and a reusable password sent with every connection could be captured.
  - *Proposed Solution:*
    1. Identify each paired OpenFareScraper instance by a client certificate (mutual TLS). OpenFareScraper creates its own key pair (ECDSA P-256, 10-year validity), and the private key never leaves it.
    2. Ask the host for the address OpenFareScraper will use to reach the relay, such as a VPN address or a public name with a forwarded port, filled in with the detected local IP address.
    3. Create pairing codes on the admin page, as one string starting with `ofsp1:`. Each code holds the relay's address, certificate fingerprint and a one-time secret, expires after 15 minutes, works once, and stops working after 5 failed attempts.
    4. While a code is active, accept one pairing request without a client certificate. OpenFareScraper checks the relay's fingerprint, then sends the one-time secret and its certificate. At all other times, close connections without a paired certificate straight away.
    5. Trust only the paired certificates on the relay port, so unknown connections fail during the TLS handshake.
    6. Allow up to 10 paired instances, each with its own name and certificate, so production and development can share a relay.
    7. Rate-limit pairing attempts and list paired instances on the admin page.
    8. Add a probe script that tests the relay with a client certificate.

### Release v0.1.5: Revoke & Re-Pair
- **Access Must Be Removable**
  - *Problem:* The host needs to cut off an OpenFareScraper instance, or replace its certificate.
  - *Proposed Solution:*
    1. Revoke a paired instance from the admin page: remove its certificate, reload the trusted list with `server.setSecureContext()`, and close its open connections immediately.
    2. Re-pair by creating a new code. The instance's new certificate replaces its old one.
    3. Show when each instance last connected.

### Release v0.1.6: Destination Rules
- **The Relay Must Not Reach the Host's Network**
  - *Problem:* Without rules, a relay could be used to reach devices on the host's local network.
  - *Proposed Solution:*
    1. Add a destination check, tested on its own before any traffic is relayed.
    2. Block private, loopback, link-local, CGNAT, multicast and cloud metadata addresses for IPv4 and IPv6, including IPv4-mapped IPv6 addresses.
    3. Check the address after the DNS lookup and connect to that same address, so a hostname cannot be switched to a local address after it is checked.
    4. Connect over IPv4 only, so Google sees one consistent address that matches the public IP address shown. IPv6 may become a setting later.
    5. Allow `CONNECT` to port 443 only. Everything Google and KAYAK need is HTTPS.

### Release v0.1.7: Relay Traffic
- **Forward OpenFareScraper's Traffic**
  - *Problem:* The relay does not yet carry any traffic.
  - *Proposed Solution:*
    1. Accept HTTP `CONNECT` requests on the relay port from paired instances only, with every destination passing the v0.1.6 rules.
    2. Look up hostnames at the relay, so DNS answers match the relay's location.
    3. Refuse anything else, including plain HTTP requests, with a clear error.
    4. Test with a probe that runs a page load through the relay and reports the public IP address seen.

### Release v0.1.8: Allowed Sites
- **The Relay Should Carry Flight Searches Only**
  - *Problem:* A relay that reaches any public site gives the host less assurance, and could be misused if an OpenFareScraper instance were ever compromised.
  - *Proposed Solution:*
    1. Allow only Google and KAYAK domain families, their asset domains and `api.ipify.org` by default.
    2. Let the host switch to allowing any public site.
    3. Record blocked domains, and tune the list on the development instance until Google and KAYAK pages load as they do without the relay.

### Release v0.1.9: Pause & Limits
- **The Host's Connection Needs Protecting**
  - *Problem:* The relay uses someone else's internet connection, and the host needs control over how much.
  - *Proposed Solution:*
    1. Add a pause switch on the admin page that refuses new connections and closes open ones.
    2. Add optional daily limits on connections and data transferred, off by default, with suggested values shown beside the setting and a clear error when a limit is reached. Days reset at midnight in the container's `TZ`.

### Release v0.1.10: Recent Activity
- **The Host Cannot See What Was Used**
  - *Problem:* The host has no record of how the relay is being used.
  - *Proposed Solution:*
    1. Show counts per paired instance and the domains reached, without full URLs.
    2. Show refused connections and the reason, including blocked domains.
    3. Keep 30 days of history and delete older entries automatically.

### Release v0.1.11: Update Checks & Announcements
- **Hosts Do Not Follow GitHub**
  - *Problem:* A host may never learn that a newer or security-fix version exists.
  - *Proposed Solution:*
    1. Check GitHub releases and show **Update available** on the admin page, using the same approach as OpenFareScraper, with a setting to turn it off.
    2. Show notices from `.github/announcements.json`, limited to the versions each notice applies to.

### Release v0.2.0: Ready for OpenFareScraper
- **OpenFareScraper Needs a Stable Relay to Build Against**
  - *Problem:* OpenFareScraper v0.7.16 needs a fixed pairing format and a way to read the relay's status.
  - *Proposed Solution:*
    1. Freeze the pairing code format and the protocol version.
    2. Add an authenticated status endpoint for paired instances that reports version, protocol version, public IP address, pause state and limits.
    3. Document setup over a VPN and over a forwarded port, including keeping the relay's traffic out of a site-to-site VPN tunnel.
    4. Document backing up the data volume instead of a backup feature. It holds the relay's private key, and a lost volume only means pairing again.
    5. Add Getting Started and setup pages to the FlightSentry website, alongside OpenFareScraper's.
    6. Publish the multi-arch image.

### Release v0.3.X: Relay Connects to OpenFareScraper
- **Some Hosts Cannot Open a Port or Run a VPN**
  - *Problem:* OpenFareScraper must be able to reach the relay, which is not always possible at the other site.
  - *Proposed Solution:*
    1. Let the relay open a tunnel to OpenFareScraper and carry the same traffic over it.
    2. Pair in the reverse direction, with the code created in OpenFareScraper and pasted into the relay.
    3. Plan the matching OpenFareScraper changes separately, since it would accept connections from the internet.
