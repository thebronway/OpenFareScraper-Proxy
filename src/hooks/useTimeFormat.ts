'use client';

import { useCallback, useState } from 'react';
import { goToLogin } from '@/components/common/signedOut';
import type { TimeFormat } from '@/config/timeFormat';

export interface SaveResult {
  ok: boolean;
  error?: string;
}

/** Holds the saved time format and saves a new one through POST /api/settings. */
export function useTimeFormat(initial: TimeFormat) {
  const [timeFormat, setTimeFormat] = useState(initial);
  const [saving, setSaving] = useState(false);

  const saveTimeFormat = useCallback(async (next: TimeFormat): Promise<SaveResult> => {
    setSaving(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'setTimeFormat', timeFormat: next }),
      });
      if (res.status === 401) {
        goToLogin();
        return { ok: false, error: 'Signed out.' };
      }
      const data = (await res.json().catch(() => ({}))) as { settings?: { timeFormat?: TimeFormat }; error?: string };
      if (!res.ok || !data.settings?.timeFormat) return { ok: false, error: data.error ?? 'The time format was not saved.' };
      setTimeFormat(data.settings.timeFormat);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error. Check the connection to the relay.' };
    } finally {
      setSaving(false);
    }
  }, []);

  return { timeFormat, saving, saveTimeFormat };
}
