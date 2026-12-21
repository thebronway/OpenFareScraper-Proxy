import { z } from 'zod';
import type { Db } from '@/db/index';
import { countPairedInstances, pairedInstanceNameExists } from '@/db/pairedInstances';
import { getRelayCertificate } from '@/db/relayCertificate';
import { setRelayAddress } from '@/db/relayEndpoint';
import { getStatusReport } from '@/services/status/statusReport';
import { instanceNameSchema } from './instanceName';
import { MAX_PAIRED_INSTANCES } from './limits';
import { cancelPairingCode, createPairingCode } from './pairingCodes';
import { parseRelayAddress } from './relayAddress';

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('createCode'), instanceName: z.string().max(200), address: z.string().max(300) }).strict(),
  z.object({ action: z.literal('cancelCode') }).strict(),
]);

export interface PairingActionContext {
  version: string;
  now: number;
}

export interface PairingActionResult {
  status: 200 | 400 | 409;
  body: Record<string, unknown>;
}

const fail = (status: 400 | 409, error: string): PairingActionResult => ({ status, body: { error } });

/** Handles POST /api/pairing. The caller has already checked the session and request origin. */
export function handlePairingAction(db: Db, rawBody: unknown, ctx: PairingActionContext): PairingActionResult {
  const parsed = actionSchema.safeParse(rawBody);
  if (!parsed.success) return fail(400, parsed.error.issues[0]?.message ?? 'Invalid request.');
  const report = () => getStatusReport(db, ctx.version, ctx.now);

  if (parsed.data.action === 'cancelCode') {
    cancelPairingCode(db);
    return { status: 200, body: { report: report() } };
  }

  const name = instanceNameSchema.safeParse(parsed.data.instanceName);
  if (!name.success) return fail(400, name.error.issues[0]?.message ?? 'Enter a valid name.');
  const address = parseRelayAddress(parsed.data.address);
  if (!address.ok) return fail(400, address.error);
  const certificate = getRelayCertificate(db);
  if (!certificate) return fail(409, 'The relay has not created its certificate yet. Check that the relay is running.');
  if (countPairedInstances(db) >= MAX_PAIRED_INSTANCES) {
    return fail(409, `The relay already has ${MAX_PAIRED_INSTANCES} paired instances.`);
  }
  if (pairedInstanceNameExists(db, name.data)) return fail(409, 'Another paired instance has this name.');

  setRelayAddress(db, address.address, ctx.now);
  const created = createPairingCode(db, {
    instanceName: name.data,
    address: address.address,
    relayFingerprint: certificate.fingerprint,
    now: ctx.now,
  });
  console.log(`[Admin] Created a pairing code for "${name.data}" (${address.address})`);
  return { status: 200, body: { code: created.code, expiresAt: new Date(created.expiresAt).toISOString(), report: report() } };
}
