# OpenFareScraper-Proxy Roadmap

*Last updated: 2026-12-31*  
*Current Version: v0.1.13*

## Overview
OpenFareScraper-Proxy is a small relay container that runs at another site, so OpenFareScraper's searches can use that site's internet connection. The browser stays in OpenFareScraper, and only its traffic passes through the relay. This document tracks the releases needed to build it. Each release is kept small, so it can be tested on its own before the next one starts.

OpenFareScraper connects to the relay, over a VPN or a forwarded port. A later release adds the reverse direction, where the relay connects to OpenFareScraper.

## Release Roadmap

### Release v0.2.0: Ready for OpenFareScraper
- **OpenFareScraper Needs a Stable Relay to Build Against**
  - *Problem:* OpenFareScraper v0.7.20 needs a fixed pairing format and a way to read the relay's status.
  - *Proposed Solution:*
    1. Freeze the pairing code format and the protocol version.
    2. Add an authenticated status endpoint for paired instances that reports version, protocol version, public IP address, pause state and limits.
    3. Document setup over a VPN and over a forwarded port, including keeping the relay's traffic out of a site-to-site VPN tunnel.
    4. Document backing up the data volume instead of a backup feature. It holds the relay's private key, and a lost volume only means pairing again.
    5. Add Getting Started and setup pages to the FlightSentry website, alongside OpenFareScraper's.
    6. Publish the multi-arch image.
    7. Let the host name this relay on the admin page, such as the site it runs at. The name is stored locally.
    8. Include the relay's name, version and update status (the latest version on GitHub and whether an update is available) in the status endpoint, so OpenFareScraper can show them for each relay it uses.

### Release v0.3.X: Relay Connects to OpenFareScraper
- **Some Hosts Cannot Open a Port or Run a VPN**
  - *Problem:* OpenFareScraper must be able to reach the relay, which is not always possible at the other site.
  - *Proposed Solution:*
    1. Let the relay open a tunnel to OpenFareScraper and carry the same traffic over it.
    2. Pair in the reverse direction, with the code created in OpenFareScraper and pasted into the relay.
    3. Plan the matching OpenFareScraper changes separately, since it would accept connections from the internet.
