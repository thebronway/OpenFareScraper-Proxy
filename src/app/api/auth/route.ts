import { NextResponse, type NextRequest } from 'next/server';
import { getDb } from '@/db/index';
import { getAuthConfig } from '@/db/authConfig';
import { handleAuthAction } from '@/services/auth/authActions';
import { checkSameOriginJson } from '@/services/auth/requestGuard';
import { readRequestInfo } from '@/services/auth/requestInfo';
import { getSessionFromToken, SESSION_COOKIE_NAME } from '@/services/auth/sessions';

export const dynamic = 'force-dynamic';

const MAX_BODY_BYTES = 4096;

function json(body: unknown, status = 200, headers?: Record<string, string>): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', ...headers },
  });
}

export async function GET(req: NextRequest) {
  const db = getDb();
  const hasPassword = Boolean(getAuthConfig(db).passwordHash);
  const session = getSessionFromToken(db, req.cookies.get(SESSION_COOKIE_NAME)?.value, Date.now());
  return json({ hasPassword, authenticated: session !== null });
}

export async function POST(req: NextRequest) {
  const info = readRequestInfo(req.headers);
  const guardError = checkSameOriginJson(req.headers, info.origin);
  if (guardError) return json({ error: guardError.error }, guardError.status);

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

  const result = await handleAuthAction(getDb(), body, {
    clientAddress: info.clientAddress,
    userAgent: info.userAgent,
    sessionToken: req.cookies.get(SESSION_COOKIE_NAME)?.value,
    now: Date.now(),
  });

  const res = json(
    result.body,
    result.status,
    result.retryAfterSeconds ? { 'Retry-After': String(result.retryAfterSeconds) } : undefined
  );

  if (result.cookie?.kind === 'set') {
    res.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: result.cookie.token,
      httpOnly: true,
      sameSite: 'lax',
      secure: info.secure,
      path: '/',
      expires: new Date(result.cookie.expiresAt),
    });
  } else if (result.cookie?.kind === 'clear') {
    res.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: '',
      httpOnly: true,
      sameSite: 'lax',
      secure: info.secure,
      path: '/',
      maxAge: 0,
    });
  }
  return res;
}
