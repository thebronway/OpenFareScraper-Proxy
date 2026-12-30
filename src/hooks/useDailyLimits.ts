'use client';

import { useCallback, useState } from 'react';
import { goToLogin } from '@/components/common/signedOut';
import type { DailyLimits } from '@/config/dailyLimits';
import type { SaveResult } from './useTimeFormat';

/** Holds the daily limits and saves a change through POST /api/settings. */
export function useDailyLimits(initial: DailyLimits) {
  const [dailyLimits, setDailyLimits] = useState(initial);
  const [saving, setSaving] = useState(false);

  const saveDailyLimits = useCallback(async (next: DailyLimits): Promise<SaveResult> => {
    setSaving(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'setDailyLimits', ...next }),
      });
      if (res.status === 401) {
        goToLogin();
        return { ok: false, error: 'Signed out.' };
      }
      const data = (await res.json().catch(() => ({}))) as { settings?: { dailyLimits?: DailyLimits }; error?: string };
      if (!res.ok || !data.settings?.dailyLimits) return { ok: false, error: data.error ?? 'The limit was not saved.' };
      setDailyLimits(data.settings.dailyLimits);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error. Check the connection to the relay.' };
    } finally {
      setSaving(false);
    }
  }, []);

  return { dailyLimits, saving, saveDailyLimits };
}
