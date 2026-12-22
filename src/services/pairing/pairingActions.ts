import { z } from 'zod';
import type { Db } from '@/db/index';
import { countPairedInstances, deletePairedInstance, getPairedInstanceById, pairedInstanceNameExists } from '@/db/pairedInstances';
import { deletePairingCodeForInstance } from '@/db/pairingCode';
import { getRelayCertificate } from '@/db/relayCertificate';
import { setRelayAddress } from '@/db/relayEndpoint';
import { getStatusReport } from '@/services/status/statusReport';
import { instanceNameSchema } from './instanceName';
import { MAX_PAIRED_INSTANCES } from './limits';
import { cancelPairingCode, createPairingCode } from './pairingCodes';
import { parseRelayAddress } from './relayAddress';

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('createCode'), instanceName: z.string().max(200), address: z.string().max(300) }).strict(),
  z.object({ action: z.literal('createRepairCode'), instanceId: z.number().int().positive(), address: z.string().max(300) }).strict(),
  z.object({ action: z.literal('cancelCode') }).strict(),
  z.object({ action: z.literal('revokeInstance'), instanceId: z.number().int().positive() }).strict(),
]);

const INSTANCE_GONE = 'That instance is no longer paired.';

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

  const data = parsed.data;
  if (data.action === 'cancelCode') {
    cancelPairingCode(db);
    return { status: 200, body: { report: report() } };
  }

  if (data.action === 'revokeInstance') {
    // The relay stops trusting the certificate and closes its connections when it next reloads the trusted list
    const revoked = db.transaction(() => {
      const instance = deletePairedInstance(db, data.instanceId);
      if (instance) deletePairingCodeForInstance(db, instance.id);
      return instance;
    }).immediate();
    if (!revoked) return fail(409, INSTANCE_GONE);
    console.log(`[Admin] Revoked "${revoked.name}" (SHA-256 ${revoked.fingerprint})`);
    return { status: 200, body: { report: report() } };
  }

  let instanceName: string;
  let replacesInstanceId: number | undefined;
  if (data.action === 'createRepairCode') {
    const target = getPairedInstanceById(db, data.instanceId);
    if (!target) return fail(409, INSTANCE_GONE);
    instanceName = target.name;
    replacesInstanceId = target.id;
  } else {
    const name = instanceNameSchema.safeParse(data.instanceName);
    if (!name.success) return fail(400, name.error.issues[0]?.message ?? 'Enter a valid name.');
    instanceName = name.data;
  }
  const address = parseRelayAddress(data.address);
  if (!address.ok) return fail(400, address.error);
  const certificate = getRelayCertificate(db);
  if (!certificate) return fail(409, 'The relay has not created its certificate yet. Check that the relay is running.');
  if (replacesInstanceId === undefined) {
    if (countPairedInstances(db) >= MAX_PAIRED_INSTANCES) {
      return fail(409, `The relay already has ${MAX_PAIRED_INSTANCES} paired instances.`);
    }
    if (pairedInstanceNameExists(db, instanceName)) return fail(409, 'Another paired instance has this name. Use Re-pair to replace its certificate.');
  }

  setRelayAddress(db, address.address, ctx.now);
  const created = createPairingCode(db, {
    instanceName,
    address: address.address,
    relayFingerprint: certificate.fingerprint,
    now: ctx.now,
    replacesInstanceId,
  });
  console.log(`[Admin] Created a ${replacesInstanceId === undefined ? 'pairing' : 're-pair'} code for "${instanceName}" (${address.address})`);
  return { status: 200, body: { code: created.code, expiresAt: new Date(created.expiresAt).toISOString(), report: report() } };
}
