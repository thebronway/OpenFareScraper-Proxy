# OpenFareScraper-Proxy

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Version](https://img.shields.io/badge/version-v0.1.3-green.svg)

### A small self-hosted relay that lets [OpenFareScraper](https://github.com/thebronway/OpenFareScraper) search through another site's internet connection.
Built with Next.js, SQLite, Node.js 24, and Docker.

**Status:** In development. The admin page, reachable from the local network only, shows the relay's status, public IP address, version and timezone, and lets the host change the admin username and password. v0.1.3 adds the version and timezone cards and a 12-hour or 24-hour time choice. The relay does not forward traffic yet.

OpenFareScraper-Proxy runs at another site, such as a friend's or family member's home. OpenFareScraper's browser stays where it is, and only its traffic passes through the relay, so searches use that site's public IP address.

**Roadmap:** [Project Roadmap](./ROADMAP.md)  
**Changelog:** [Changelog](./CHANGELOG.md)  
**Support:** [Buy me a coffee](https://buymeacoffee.com/brianconway)

## Planned Features
- **Pairing Codes:** Add a relay to OpenFareScraper by pasting a code. Codes work once, expire after 15 minutes, and each paired instance can be revoked or re-paired.
- **Encryption:** Traffic between OpenFareScraper and the relay is encrypted. OpenFareScraper checks the relay's certificate fingerprint, and the relay accepts only paired OpenFareScraper instances, each identified by its own client certificate.
- **Local Network Protection:** The relay refuses to reach the host's local network, allows HTTPS (port 443) only, and by default reaches Google Flights and KAYAK only.
- **Admin Page:** On its own port, local network only by default, showing status, version, public IP address, paired instances and recent activity.
- **Host Controls:** A pause switch and optional daily limits, so the host controls how much of their connection is used.
- **Connection Options:** OpenFareScraper connects to the relay over a VPN or a forwarded port. A later release lets the relay connect to OpenFareScraper instead.
- **Multi-Arch Images:** Built for `amd64` and `arm64`.

## Author
Check out my other projects at [brian.conway.im](https://brian.conway.im/).
Find this or any of my other projects useful or helpful? [Support my work (Buy me a coffee)](https://buymeacoffee.com/brianconway).

## Acknowledgments
This project was coded with AI assistance, but fully reviewed, tested, and approved by hand. See [AIACKNOWLEDGMENT.md](AIACKNOWLEDGMENT.md) for details.
