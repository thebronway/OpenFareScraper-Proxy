import https from 'node:https';
import net from 'node:net';

export const LOOKUP_TIMEOUT_MS = 10_000;
export const LOOKUP_MAX_RESPONSE_BYTES = 1024;

export class PublicIpLookupError extends Error {}

export interface LookupDeps {
  /** Replaced in tests with http.request against a local server. */
  request: typeof https.request;
  timeoutMs: number;
}

const defaultDeps: LookupDeps = { request: https.request, timeoutMs: LOOKUP_TIMEOUT_MS };

/** Reads an IPv4 address from a plain-text body or a JSON body such as {"ip":"203.0.113.7"}. */
export function parseIpResponse(body: string): string {
  const text = body.trim();
  let candidate: unknown = text;
  if (text.startsWith('{')) {
    try {
      candidate = (JSON.parse(text) as { ip?: unknown }).ip;
    } catch {
      throw new PublicIpLookupError('The lookup service returned invalid JSON.');
    }
  }
  if (typeof candidate !== 'string' || !net.isIPv4(candidate.trim())) {
    throw new PublicIpLookupError('The lookup service did not return an IPv4 address.');
  }
  return candidate.trim();
}

/**
 * Asks the lookup service for this host's public address, over IPv4 only so it matches the
 * address the relay will use. Redirects are not followed.
 */
export function lookupPublicIp(lookupUrl: string, deps: LookupDeps = defaultDeps): Promise<string> {
  const url = new URL(lookupUrl);
  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      reject(error instanceof PublicIpLookupError ? error : new PublicIpLookupError(error.message));
    };

    const req = deps.request(
      {
        hostname: url.hostname.replace(/^\[|\]$/g, ''),
        port: url.port || undefined,
        path: `${url.pathname}${url.search}`,
        method: 'GET',
        family: 4,
        headers: { Accept: 'application/json, text/plain', 'User-Agent': 'OpenFareScraper-Proxy' },
        timeout: deps.timeoutMs,
      },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          fail(new PublicIpLookupError(`The lookup service answered HTTP ${res.statusCode}.`));
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > LOOKUP_MAX_RESPONSE_BYTES) {
            fail(new PublicIpLookupError('The lookup service response was too large.'));
            req.destroy();
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => {
          if (settled) return;
          try {
            const ip = parseIpResponse(Buffer.concat(chunks).toString('utf8'));
            settled = true;
            resolve(ip);
          } catch (error) {
            fail(error as Error);
          }
        });
        res.on('error', fail);
      }
    );
    req.on('timeout', () => {
      fail(new PublicIpLookupError('The lookup service did not answer in time.'));
      req.destroy();
    });
    req.on('error', fail);
    req.end();
  });
}
