'use client';

import { useCallback, useState } from 'react';
import { goToLogin } from '@/components/common/signedOut';
import type { SaveResult } from '@/hooks/useTimeFormat';
import type { StatusReport } from '@/services/status/statusReport';

/** Holds the relay certificate and replaces it through POST /api/certificate. */
export function useCertificate(initial: StatusReport['certificate']) {
  const [certificate, setCertificate] = useState(initial);
  const [replacing, setReplacing] = useState(false);

  const replaceCertificate = useCallback(async (): Promise<SaveResult> => {
    setReplacing(true);
    try {
      const res = await fetch('/api/certificate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'replace' }),
      });
      if (res.status === 401) {
        goToLogin();
        return { ok: false, error: 'Signed out.' };
      }
      const data = (await res.json().catch(() => ({}))) as { report?: StatusReport; error?: string };
      if (data.report) setCertificate(data.report.certificate);
      return res.ok ? { ok: true } : { ok: false, error: data.error ?? 'The certificate was not replaced.' };
    } catch {
      return { ok: false, error: 'Network error. Check the connection to the relay.' };
    } finally {
      setReplacing(false);
    }
  }, []);

  return { certificate, replacing, replaceCertificate };
}
