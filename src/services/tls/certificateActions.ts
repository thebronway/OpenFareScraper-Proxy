import { z } from 'zod';
import type { Db } from '@/db/index';
import { getStatusReport } from '@/services/status/statusReport';
import type { GeneratedCertificate } from './certificateGenerator';
import { replaceRelayCertificateNow } from './relayCertificate';

const actionSchema = z.discriminatedUnion('action', [z.object({ action: z.literal('replace') }).strict()]);

export interface CertificateActionContext {
  version: string;
  now: number;
  generate?: (now: number) => Promise<GeneratedCertificate>;
}

export interface CertificateActionResult {
  status: 200 | 400;
  body: Record<string, unknown>;
}

/** Handles POST /api/certificate. The caller has already checked the session and request origin. */
export async function handleCertificateAction(db: Db, rawBody: unknown, ctx: CertificateActionContext): Promise<CertificateActionResult> {
  const parsed = actionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return { status: 400, body: { error: parsed.error.issues[0]?.message ?? 'Invalid request.' } };
  }
  const certificate = await replaceRelayCertificateNow(db, ctx.now, ctx.generate);
  console.log(`[Admin] Replaced the relay TLS certificate (SHA-256 ${certificate.fingerprint})`);
  return { status: 200, body: { report: getStatusReport(db, ctx.version, Date.now()) } };
}
