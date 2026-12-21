/** Rejects cross-site and non-JSON requests that change state, as OpenFareScraper does. */
interface HeaderReader {
  get(name: string): string | null;
}

export interface GuardError {
  status: 403 | 415;
  error: string;
}

export function checkSameOriginJson(headers: HeaderReader, expectedOrigin: string): GuardError | null {
  const fetchSite = headers.get('sec-fetch-site')?.trim().toLowerCase();
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return { status: 403, error: 'Cross-site requests are not permitted.' };
  }

  const origin = headers.get('origin')?.trim();
  if (origin) {
    if (origin !== expectedOrigin) return { status: 403, error: 'Request origin mismatch.' };
  } else {
    const referer = headers.get('referer')?.trim();
    if (referer) {
      let refererOrigin: string;
      try {
        refererOrigin = new URL(referer).origin;
      } catch {
        return { status: 403, error: 'Invalid request referer.' };
      }
      if (refererOrigin !== expectedOrigin) return { status: 403, error: 'Request referer mismatch.' };
    }
  }

  const contentType = headers.get('content-type')?.toLowerCase() ?? '';
  if (!contentType.includes('application/json')) {
    return { status: 415, error: 'Content-Type must be application/json.' };
  }
  return null;
}
