'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { goToLogin } from '@/components/common/signedOut';
import type { RefreshOutcome } from '@/services/status/publicIpRefresh';
import type { StatusReport } from '@/services/status/statusReport';

/** How often the open page reads the status. */
export const STATUS_POLL_INTERVAL_MS = 30_000;
/** While a pairing code is active, so a new pairing shows within seconds. */
export const PAIRING_POLL_INTERVAL_MS = 3_000;

export interface ActionResult {
  ok: boolean;
  outcome?: RefreshOutcome;
  report?: StatusReport;
  error?: string;
}

/** The relay applies a pause within 2 seconds, so the page reads the status again after this long. */
const PAUSE_POLL_DELAY_MS = 5_000;

/** A pairing code as created, held only in this page's memory: the server keeps just its secret's hash. */
export interface NewPairingCode {
  code: string;
  expiresAt: string;
}

async function postAction(
  url: '/api/status' | '/api/pairing',
  body: unknown
): Promise<{ ok: boolean; data: { outcome?: RefreshOutcome; report?: StatusReport; error?: string; code?: string; expiresAt?: string } }> {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { ok: res.ok, data: await res.json() };
}

/** Holds the status report: refreshes the public IP when the page opens, then polls while it is visible. */
export function useRelayStatus(initialReport: StatusReport) {
  const [report, setReport] = useState(initialReport);
  const [refreshing, setRefreshing] = useState(false);
  const [pausing, setPausing] = useState(false);
  const [pairingBusy, setPairingBusy] = useState(false);
  const [newCode, setNewCode] = useState<NewPairingCode | null>(null);
  const busyRef = useRef(refreshing);
  useEffect(() => {
    busyRef.current = refreshing;
  }, [refreshing]);

  const poll = useCallback(async () => {
    if (busyRef.current || document.visibilityState !== 'visible') return;
    try {
      const res = await fetch('/api/status', { cache: 'no-store' });
      if (res.status === 401) {
        goToLogin();
        return;
      }
      if (res.ok) setReport((await res.json()) as StatusReport);
    } catch {
      // Keep the last report. The next poll tries again.
    }
  }, []);

  const refreshPublicIp = useCallback(async (): Promise<ActionResult> => {
    setRefreshing(true);
    try {
      const { ok, data } = await postAction('/api/status', { action: 'refreshPublicIp' });
      if (data.report) setReport(data.report);
      return ok ? { ok, outcome: data.outcome, report: data.report } : { ok, error: data.error ?? 'The request failed.' };
    } catch {
      return { ok: false, error: 'Network error. Check the connection to the relay.' };
    } finally {
      setRefreshing(false);
    }
  }, []);

  const setPaused = useCallback(async (paused: boolean): Promise<ActionResult> => {
    setPausing(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'setPaused', paused }),
      });
      if (res.status === 401) {
        goToLogin();
        return { ok: false, error: 'Signed out.' };
      }
      const data = (await res.json().catch(() => ({}))) as { settings?: { paused?: boolean }; error?: string };
      const saved = data.settings?.paused;
      if (!res.ok || saved === undefined) return { ok: false, error: data.error ?? 'The change was not saved.' };
      setReport((current) => ({ ...current, usage: { ...current.usage, paused: saved } }));
      setTimeout(() => void poll(), PAUSE_POLL_DELAY_MS);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error. Check the connection to the relay.' };
    } finally {
      setPausing(false);
    }
  }, [poll]);

  /** With repairInstanceId, creates a re-pair code that gives that instance a new certificate. */
  const createPairingCode = useCallback(async (instanceName: string, address: string, repairInstanceId?: number): Promise<ActionResult> => {
    setPairingBusy(true);
    try {
      const body =
        repairInstanceId === undefined
          ? { action: 'createCode', instanceName, address }
          : { action: 'createRepairCode', instanceId: repairInstanceId, address };
      const { ok, data } = await postAction('/api/pairing', body);
      if (data.report) setReport(data.report);
      if (ok && data.code && data.expiresAt) {
        setNewCode({ code: data.code, expiresAt: data.expiresAt });
        return { ok, report: data.report };
      }
      return { ok: false, error: data.error ?? 'The pairing code was not created.' };
    } catch {
      return { ok: false, error: 'Network error. Check the connection to the relay.' };
    } finally {
      setPairingBusy(false);
    }
  }, []);

  const cancelPairingCode = useCallback(async (): Promise<ActionResult> => {
    setPairingBusy(true);
    try {
      const { ok, data } = await postAction('/api/pairing', { action: 'cancelCode' });
      if (data.report) setReport(data.report);
      if (ok) setNewCode(null);
      return ok ? { ok, report: data.report } : { ok, error: data.error ?? 'The pairing code was not cancelled.' };
    } catch {
      return { ok: false, error: 'Network error. Check the connection to the relay.' };
    } finally {
      setPairingBusy(false);
    }
  }, []);

  const revokeInstance = useCallback(async (instanceId: number): Promise<ActionResult> => {
    setPairingBusy(true);
    try {
      const { ok, data } = await postAction('/api/pairing', { action: 'revokeInstance', instanceId });
      if (data.report) setReport(data.report);
      return ok ? { ok, report: data.report } : { ok, error: data.error ?? 'The instance was not revoked.' };
    } catch {
      return { ok: false, error: 'Network error. Check the connection to the relay.' };
    } finally {
      setPairingBusy(false);
    }
  }, []);

  useEffect(() => {
    void refreshPublicIp();
  }, [refreshPublicIp]);

  const pairingActive = report.pairing.code?.state === 'active';
  useEffect(() => {
    const timer = setInterval(() => void poll(), pairingActive ? PAIRING_POLL_INTERVAL_MS : STATUS_POLL_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void poll();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [poll, pairingActive]);

  // Show the code only while the server still holds it as the active one
  const visibleCode =
    newCode && pairingActive && report.pairing.code?.expiresAt === newCode.expiresAt ? newCode : null;

  return {
    report,
    refreshing,
    refreshPublicIp,
    pausing,
    setPaused,
    pairingBusy,
    newCode: visibleCode,
    createPairingCode,
    cancelPairingCode,
    revokeInstance,
  };
}
