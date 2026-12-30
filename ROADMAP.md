# OpenFareScraper-Proxy Roadmap

*Last updated: 2026-12-30*  
*Current Version: v0.1.11*

## Overview
OpenFareScraper-Proxy is a small relay container that runs at another site, so OpenFareScraper's searches can use that site's internet connection. The browser stays in OpenFareScraper, and only its traffic passes through the relay. This document tracks the releases needed to build it. Each release is kept small, so it can be tested on its own before the next one starts.

OpenFareScraper connects to the relay, over a VPN or a forwarded port. A later release adds the reverse direction, where the relay connects to OpenFareScraper.

## Release Roadmap

### Release v0.1.12: Recent Activity
- **The Host Cannot See What Was Used**
  - *Problem:* The host has no record of how the relay is being used.
  - *Proposed Solution:*
    1. Show counts per paired instance and the domains reached, without full URLs.
    2. Show refused connections and the reason, including blocked domains.
    3. Keep 30 days of history and delete older entries automatically.

### Release v0.1.13: Update Checks & Announcements
- **Hosts Do Not Follow GitHub**
  - *Problem:* A host may never learn that a newer or security-fix version exists.
  - *Proposed Solution:*
    1. Check GitHub releases and show **Update available** on the admin page, using the same approach as OpenFareScraper, with a setting to turn it off.
    2. Show notices from `.github/announcements.json`, limited to the versions each notice applies to.
    3. Add the update bar to the Application Version card, as in FlightSentry and OpenFareScraper: the **Check GitHub for updates & announcements every 24 hours** setting, when it last checked, the latest version on GitHub and a **Check Now** button. Pass the latest version to the version pill, so it turns amber or rose.
    4. Add the update banner across the top of the admin page, as in FlightSentry and OpenFareScraper, showing an available update and announcements, each of which can be dismissed.

### Release v0.2.0: Ready for OpenFareScraper
- **OpenFareScraper Needs a Stable Relay to Build Against**
  - *Problem:* OpenFareScraper v0.7.19 needs a fixed pairing format and a way to read the relay's status.
  - *Proposed Solution:*
    1. Freeze the pairing code format and the protocol version.
    2. Add an authenticated status endpoint for paired instances that reports version, protocol version, public IP address, pause state and limits.
    3. Document setup over a VPN and over a forwarded port, including keeping the relay's traffic out of a site-to-site VPN tunnel.
    4. Document backing up the data volume instead of a backup feature. It holds the relay's private key, and a lost volume only means pairing again.
    5. Add Getting Started and setup pages to the FlightSentry website, alongside OpenFareScraper's.
    6. Publish the multi-arch image.
    7. Let the host name this relay on the admin page, such as the site it runs at. The name is stored locally.
    8. Include the relay's name, version and update status (the latest version on GitHub and whether an update is available) in the status endpoint, so OpenFareScraper can show them for each relay it uses.

- **Some Google Searches Return No Flights Through the Relay**
  - *Problem:* On 2026-12-30, a BOS–LAX Google Flights search through the relay returned no flights twice, after 34 seconds each time. The same search without the relay returned 17 flights in 5 seconds, and JFK–LHR worked through the relay. The relay did not damage test downloads or refuse a site the search needs. Google added `sei` and `sgst` parameters to the page address on the latest failed search.
  - *Proposed Solution:*
    1. Find the cause by comparing the same searches with and without the relay, and with v0.1.10, spaced out with random waits.
    2. Fix it in the relay, or in OpenFareScraper if the cause is how its browser behaves behind a proxy, before OpenFareScraper v0.7.19 relies on the relay.

### Release v0.3.X: Relay Connects to OpenFareScraper
- **Some Hosts Cannot Open a Port or Run a VPN**
  - *Problem:* OpenFareScraper must be able to reach the relay, which is not always possible at the other site.
  - *Proposed Solution:*
    1. Let the relay open a tunnel to OpenFareScraper and carry the same traffic over it.
    2. Pair in the reverse direction, with the code created in OpenFareScraper and pasted into the relay.
    3. Plan the matching OpenFareScraper changes separately, since it would accept connections from the internet.
