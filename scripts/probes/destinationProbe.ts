/**
 * Checks a destination against the relay's rules, with Google and KAYAK only allowed unless --any-site is given, as the relay will for each CONNECT request, and reports the
 * address it resolved to or why it was refused. Run it through scripts/probe-destination.sh.
 *
 *   destinationProbe.ts <host[:port]>             check only; the port defaults to 443
 *   destinationProbe.ts <host[:port]> --connect   also open one TCP connection to the checked address and close it
 *   --any-site                                   check as if any public site is allowed
 */
import { isFlightSite } from '@/relay/destinations/allowedSites';
import { connectDestination } from '@/relay/destinations/connectDestination';
import { parseConnectTarget } from '@/relay/destinations/connectTarget';
import { resolveDestination } from '@/relay/destinations/resolveDestination';

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const connect = args.includes('--connect');
  const isSiteAllowed = args.includes('--any-site') ? () => true : isFlightSite;
  const input = args.find((arg) => !arg.startsWith('--'));
  if (!input) {
    console.error('Usage: probe-destination.sh <host[:port]> [--connect] [--any-site]');
    return 2;
  }
  const authority = /:\d+$/.test(input) ? input : `${input}:443`;

  if (connect) {
    const outcome = await connectDestination(authority, { isSiteAllowed });
    if (!outcome.ok) {
      console.log(`Refused ${authority}: ${outcome.reason}${outcome.address ? ` (${outcome.address})` : ''}`);
      return 1;
    }
    outcome.socket.destroy();
    console.log(`Allowed ${authority}: connected to ${outcome.address}:${outcome.port} and closed the connection.`);
    return 0;
  }

  const parsed = parseConnectTarget(authority);
  if (!parsed.ok) {
    console.log(`Refused ${authority}: ${parsed.reason}`);
    return 1;
  }
  if (!isSiteAllowed(parsed.target.host)) {
    console.log(`Refused ${authority}: site not allowed`);
    return 1;
  }
  const destination = await resolveDestination(parsed.target);
  if (!destination.ok) {
    console.log(`Refused ${authority}: ${destination.reason}${destination.address ? ` (${destination.address})` : ''}`);
    return 1;
  }
  console.log(`Allowed ${authority}: would connect to ${destination.address}:${destination.port}.`);
  return 0;
}

main().then((code) => process.exit(code), (error) => {
  console.error(error);
  process.exit(1);
});
