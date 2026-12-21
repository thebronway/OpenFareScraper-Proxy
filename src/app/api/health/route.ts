import { NextResponse } from 'next/server';
import { getDb } from '@/db/index';
import { getHealth } from '@/services/health';
import { APP_VERSION } from '@/version';

export const dynamic = 'force-dynamic';

export async function GET() {
  let result;
  try {
    result = getHealth(getDb(), APP_VERSION);
  } catch {
    result = {
      httpStatus: 503 as const,
      body: { status: 'error', version: APP_VERSION, relay: { status: 'unknown', lastSeenAt: null } },
    };
  }
  return NextResponse.json(result.body, {
    status: result.httpStatus,
    headers: { 'Cache-Control': 'no-store' },
  });
}
