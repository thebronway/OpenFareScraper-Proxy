import { NextResponse, type NextRequest } from 'next/server';
import { getDb } from '@/db/index';
import { checkSameOriginJson } from '@/services/auth/requestGuard';
import { readRequestInfo } from '@/services/auth/requestInfo';
import { getSessionFromToken, SESSION_COOKIE_NAME } from '@/services/auth/sessions';
import { handleCertificateAction } from '@/services/tls/certificateActions';
import { APP_VERSION } from '@/version';

export const dynamic = 'force-dynamic';

const MAX_BODY_BYTES = 4096;

function json(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

function signedIn(req: NextRequest): boolean {
  return getSessionFromToken(getDb(), req.cookies.get(SESSION_COOKIE_NAME)?.value, Date.now()) !== null;
}

/** The certificate's fingerprint and dates are read through GET /api/status. */
export async function POST(req: NextRequest) {
  const info = readRequestInfo(req.headers);
  const guardError = checkSameOriginJson(req.headers, info.origin);
  if (guardError) return json({ error: guardError.error }, guardError.status);
  if (!signedIn(req)) return json({ error: 'Sign in to replace the certificate.' }, 401);

  const text = await req.text();
  if (Buffer.byteLength(text) > MAX_BODY_BYTES) {
    return json({ error: 'Request body is too large.' }, 413);
  }
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: 'Invalid JSON request body.' }, 400);
  }

  const result = await handleCertificateAction(getDb(), body, { version: APP_VERSION, now: Date.now() });
  return json(result.body, result.status);
}
