import { DEFAULT_RELAY_PORT, parsePort } from '@/config/env';
import type { Db } from '@/db/index';
import { listPairedInstances } from '@/db/pairedInstances';
import { getPairingCode } from '@/db/pairingCode';
import { getPublicIpStatus } from '@/db/publicIpStatus';
import { getRelayCertificate } from '@/db/relayCertificate';
import { getRelayAddress } from '@/db/relayEndpoint';
import { MAX_PAIRED_INSTANCES } from './limits';
import { pairingCodeState, type PairingCodeState } from './pairingCodes';

export interface PairingStatus {
  /** The address saved with the last code, or null before the first one. */
  address: string | null;
  /** The public IP address and relay port, offered when no address is saved. */
  suggestedAddress: string | null;
  maxInstances: number;
  instances: {
    id: number;
    name: string;
    fingerprint: string;
    pairedAt: string;
    expiresAt: string;
    lastConnectedAt: string | null;
    /** Tunnels open now, or null when the relay is not running. */
    openConnections: number | null;
  }[];
  /** The latest code, without its secret, which is shown only once when it is created. */
  code: {
    instanceName: string;
    address: string;
    createdAt: string;
    expiresAt: string;
    state: PairingCodeState;
    failedAttempts: number;
    /** True for a re-pair code, which gives the named instance a new certificate. */
    repair: boolean;
  } | null;
}

/** The relay port as the relay reads it. Invalid values stop the relay, so the default is a fair guess here. */
export function configuredRelayPort(value = process.env.RELAY_PORT): number {
  try {
    return parsePort(value, DEFAULT_RELAY_PORT, 'RELAY_PORT');
  } catch {
    return DEFAULT_RELAY_PORT;
  }
}

/** openTunnels is the relay's open tunnels by fingerprint, or null when the relay is not running. */
export function getPairingStatus(
  db: Db,
  now: number,
  relayPort = configuredRelayPort(),
  openTunnels: ReadonlyMap<string, number> | null = null
): PairingStatus {
  const code = getPairingCode(db);
  const publicIp = getPublicIpStatus(db)?.ip ?? null;
  return {
    address: getRelayAddress(db) ?? null,
    suggestedAddress: publicIp ? `${publicIp}:${relayPort}` : null,
    maxInstances: MAX_PAIRED_INSTANCES,
    instances: listPairedInstances(db).map((instance) => ({
      id: instance.id,
      name: instance.name,
      fingerprint: instance.fingerprint,
      pairedAt: new Date(instance.pairedAt).toISOString(),
      expiresAt: new Date(instance.expiresAt).toISOString(),
      lastConnectedAt: instance.lastConnectedAt === null ? null : new Date(instance.lastConnectedAt).toISOString(),
      openConnections: openTunnels ? (openTunnels.get(instance.fingerprint) ?? 0) : null,
    })),
    code: code
      ? {
          instanceName: code.instanceName,
          address: code.address,
          createdAt: new Date(code.createdAt).toISOString(),
          expiresAt: new Date(code.expiresAt).toISOString(),
          state: pairingCodeState(code, now, getRelayCertificate(db)?.fingerprint),
          failedAttempts: code.failedAttempts,
          repair: code.replacesInstanceId !== null,
        }
      : null,
  };
}
