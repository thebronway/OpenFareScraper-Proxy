import { z } from 'zod';
import type { Db } from '@/db/index';
import { refreshPublicIp } from './publicIpRefresh';
import type { PublicIpLookupSettings } from './publicIpSettings';
import { getStatusReport } from './statusReport';

const actionSchema = z.discriminatedUnion('action', [z.object({ action: z.literal('refreshPublicIp') }).strict()]);

export interface StatusActionContext {
  version: string;
  now: number;
  settings?: PublicIpLookupSettings;
  lookup?: (url: string) => Promise<string>;
}

export interface StatusActionResult {
  status: 200 | 400;
  body: Record<string, unknown>;
}

/** Handles POST /api/status. The caller has already checked the session and request origin. */
export async function handleStatusAction(db: Db, rawBody: unknown, ctx: StatusActionContext): Promise<StatusActionResult> {
  const parsed = actionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return { status: 400, body: { error: parsed.error.issues[0]?.message ?? 'Invalid request.' } };
  }
  const outcome = await refreshPublicIp(db, { now: ctx.now, settings: ctx.settings, lookup: ctx.lookup });
  return { status: 200, body: { outcome, report: getStatusReport(db, ctx.version, Date.now(), ctx.settings) } };
}
