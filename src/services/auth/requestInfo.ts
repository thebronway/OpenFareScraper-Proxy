/**
 * Reads the client details the admin gate sets. The gate replaces any X-Forwarded-* headers
 * the browser sent, and the admin server listens on loopback only, so these can be trusted.
 */
interface HeaderReader {
  get(name: string): string | null;
}

export interface RequestInfo {
  clientAddress: string;
  userAgent: string | null;
  secure: boolean;
  origin: string;
}

function first(value: string | null): string | undefined {
  return value?.split(',')[0]?.trim() || undefined;
}

export function readRequestInfo(headers: HeaderReader): RequestInfo {
  const proto = first(headers.get('x-forwarded-proto')) === 'https' ? 'https' : 'http';
  const host = first(headers.get('x-forwarded-host')) ?? first(headers.get('host')) ?? 'localhost';
  return {
    clientAddress: first(headers.get('x-forwarded-for')) ?? 'unknown',
    userAgent: headers.get('user-agent'),
    secure: proto === 'https',
    origin: `${proto}://${host}`,
  };
}
