'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefreshOutcome } from '@/services/status/publicIpRefresh';
import type { StatusReport } from '@/services/status/statusReport';

/** How often the open page reads the status. */
export const STATUS_POLL_INTERVAL_MS = 30_000;

export interface ActionResult {
  ok: boolean;
  outcome?: RefreshOutcome;
  report?: StatusReport;
  error?: string;
}

async function postAction(
  url: '/api/status' | '/api/certificate',
  body: unknown
): Promise<{ ok: boolean; data: { outcome?: RefreshOutcome; report?: StatusReport; error?: string } }> {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { ok: res.ok, data: await res.json() };
}

/** Holds the status report: refreshes the public IP when the page opens, then polls while it is visible. */
export function useRelayStatus(initialReport: StatusReport) {
  const [report, setReport] = useState(initialReport);
  const [refreshing, setRefreshing] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const busyRef = useRef(refreshing);
  useEffect(() => {
    busyRef.current = refreshing;
  }, [refreshing]);

  const poll = useCallback(async () => {
    if (busyRef.current || document.visibilityState !== 'visible') return;
    try {
      const res = await fetch('/api/status', { cache: 'no-store' });
      if (res.status === 401) {
        window.location.reload();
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

  const replaceCertificate = useCallback(async (): Promise<ActionResult> => {
    setReplacing(true);
    try {
      const { ok, data } = await postAction('/api/certificate', { action: 'replace' });
      if (data.report) setReport(data.report);
      return ok ? { ok, report: data.report } : { ok, error: data.error ?? 'The certificate was not replaced.' };
    } catch {
      return { ok: false, error: 'Network error. Check the connection to the relay.' };
    } finally {
      setReplacing(false);
    }
  }, []);

  useEffect(() => {
    void refreshPublicIp();
    const timer = setInterval(() => void poll(), STATUS_POLL_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void poll();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [poll, refreshPublicIp]);

  return { report, refreshing, refreshPublicIp, replacing, replaceCertificate };
}
