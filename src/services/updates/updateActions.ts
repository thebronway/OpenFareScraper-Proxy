import { z } from 'zod';
import { UPDATE_DISMISS_MODES } from '@/config/updates';
import type { Db } from '@/db/index';
import { dismissAnnouncement, dismissUpdate } from '@/db/updateCheck';
import { checkForUpdates } from './updateCheck';
import { getUpdateStatus } from './updateStatus';

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('checkNow') }).strict(),
  z
    .object({
      action: z.literal('dismissUpdate'),
      version: z.string().regex(/^\d+\.\d+\.\d+$/, 'The version must be X.Y.Z.'),
      mode: z.enum(UPDATE_DISMISS_MODES),
    })
    .strict(),
  z.object({ action: z.literal('dismissAnnouncement'), id: z.string().trim().min(1).max(128) }).strict(),
]);

export interface UpdateActionContext {
  version: string;
  now: number;
  readJson?: (url: string) => Promise<unknown>;
}

export interface UpdateActionResult {
  status: 200 | 400;
  body: Record<string, unknown>;
}

/** Handles POST /api/updates. The caller has already checked the session and request origin. */
export async function handleUpdateAction(db: Db, rawBody: unknown, ctx: UpdateActionContext): Promise<UpdateActionResult> {
  const parsed = actionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return { status: 400, body: { error: parsed.error.issues[0]?.message ?? 'Invalid request.' } };
  }
  const { data } = parsed;
  if (data.action === 'checkNow') {
    await checkForUpdates(db, { now: ctx.now, force: true, readJson: ctx.readJson });
  } else if (data.action === 'dismissUpdate') {
    dismissUpdate(db, data.version, data.mode, ctx.now);
  } else {
    const shown = getUpdateStatus(db, ctx.version, ctx.now).announcements.find((item) => item.id === data.id);
    if (shown?.security) {
      return { status: 400, body: { error: 'A security notice cannot be dismissed. It goes away after updating.' } };
    }
    if (shown) dismissAnnouncement(db, data.id);
  }
  return { status: 200, body: { updates: getUpdateStatus(db, ctx.version, ctx.now) } };
}
