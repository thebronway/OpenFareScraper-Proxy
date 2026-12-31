# OpenFareScraper-Proxy

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Version](https://img.shields.io/badge/version-v0.1.13-green.svg)

### A small self-hosted relay that lets [OpenFareScraper](https://github.com/thebronway/OpenFareScraper) search through another site's internet connection.
Built with Next.js, SQLite, Node.js 24, and Docker.

**Status:** In development. The admin page, reachable from the local network only, has a dashboard with the relay's status, public IP address, open connections, usage today and paired instances, an activity page with 30 days of history, and a settings page with the version, timezone, daily limits, allowed sites, relay certificate and admin username and password. The relay port is encrypted, and the relay trusts only OpenFareScraper instances paired with a pairing code. The admin page lists them with when each last connected, and can revoke or re-pair each one. The relay forwards HTTPS traffic for paired instances to Google and KAYAK, or to any public site if the host allows it. The host can pause the relay, and set daily limits on connections and data. The admin page shows when an update is available, along with announcements and security notices, from a daily check of GitHub that the host can turn off. OpenFareScraper's side of pairing and relaying arrives in OpenFareScraper v0.7.20.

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

## How the Relay Is Secured
OpenFareScraper and the relay talk across the internet, so the connection has to do two things: keep the traffic private, and let each side be sure who is on the other end. Both are done with certificates.

A certificate works like a public ID card with a matching secret key that never leaves the machine. When two machines connect, each proves it holds the secret behind its ID card without ever sending the secret, and that same step sets up the encryption. A certificate's **fingerprint** is a short summary of the ID card: if two fingerprints match, it is the same card.

There are two kinds:

- **The relay's certificate** (one, created by the relay on first start) proves "this is the real relay". OpenFareScraper checks its fingerprint each time it connects, so an impostor cannot pretend to be the relay. The admin page shows it on the Relay Certificate card.
- **A client certificate for each OpenFareScraper instance** proves "this is a paired OpenFareScraper". The relay accepts only these, so a stranger who finds the relay's port cannot use it.

**Why not an API key?** An API key is a password sent with every connection. It only proves who the caller is, so OpenFareScraper could not tell the real relay from an impostor that collects the key. It does not encrypt anything by itself, and if it is ever captured it can be reused. With certificates the secret is never sent, so there is nothing to capture.

**Replace vs revoke.** Think of the relay as a house. *Revoking* an instance takes back one person's key: that instance can no longer connect, and the others keep working. *Replacing* the relay's certificate changes the front-door lock: every instance's saved fingerprint stops matching, so every instance must pair again. Replace it only if you think the relay's private key has been exposed, for example if someone copied its data folder.

**The relay only reaches Google and KAYAK.** By default it refuses every other site, apart from the services their pages need and `api.ipify.org`, which reports the public IP address. The host can allow any public site instead, on the admin page's Allowed Sites card.

**The relay never reaches the local network.** Whichever sites are allowed, it refuses addresses on the host's own network, such as private, loopback, link-local and cloud metadata addresses, and connects to port 443 only. It checks the address after looking the hostname up and connects to that same address, so a hostname cannot point it at a local device. It carries HTTPS through `CONNECT` tunnels only, so it never sees the pages themselves, and it refuses plain HTTP. Each paired instance can have up to 64 tunnels open.

**Setup stays simple.** You will not handle certificates or fingerprints by hand. The admin page creates a one-time pairing code that you paste into OpenFareScraper. The code carries the relay's address and fingerprint, and OpenFareScraper creates its own client certificate and registers it with the relay.

## Author
Check out my other projects at [brian.conway.im](https://brian.conway.im/).
Find this or any of my other projects useful or helpful? [Support my work (Buy me a coffee)](https://buymeacoffee.com/brianconway).

## Acknowledgments
This project was coded with AI assistance, but fully reviewed, tested, and approved by hand. See [AIACKNOWLEDGMENT.md](AIACKNOWLEDGMENT.md) for details.
