'use client';

import { useCallback, useEffect, useState } from 'react';
import { goToLogin } from '@/components/common/signedOut';
import type { UpdateDismissMode } from '@/config/updates';
import type { UpdateStatus } from '@/services/updates/updateStatus';

/** Sent with the new status, so the banners and the Application Version card stay the same. */
const UPDATES_CHANGED_EVENT = 'openfarescraper-proxy:updates-changed';

export type UpdateAction =
  | { action: 'checkNow' }
  | { action: 'dismissUpdate'; version: string; mode: UpdateDismissMode }
  | { action: 'dismissAnnouncement'; id: string };

export interface UpdateResult {
  ok: boolean;
  updates?: UpdateStatus;
  error?: string;
}

function publish(updates: UpdateStatus): void {
  window.dispatchEvent(new CustomEvent<UpdateStatus>(UPDATES_CHANGED_EVENT, { detail: updates }));
}

async function post(url: string, body: unknown): Promise<{ data: { updates?: UpdateStatus; settings?: { updateChecks?: boolean } }; error?: string }> {
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (res.status === 401) {
      goToLogin();
      return { data: {}, error: 'Signed out.' };
    }
    const data = await res.json().catch(() => ({}));
    return res.ok ? { data } : { data: {}, error: data.error ?? 'The request failed.' };
  } catch {
    return { data: {}, error: 'Network error. Check the connection to the relay.' };
  }
}

/** Holds the update status, and checks, dismisses or changes the setting through the API. */
export function useUpdateStatus(initial: UpdateStatus) {
  const [updates, setUpdates] = useState(initial);
  const [busy, setBusy] = useState(false);

  useEffect(() => setUpdates(initial), [initial]);

  useEffect(() => {
    const onChange = (event: Event) => setUpdates((event as CustomEvent<UpdateStatus>).detail);
    window.addEventListener(UPDATES_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(UPDATES_CHANGED_EVENT, onChange);
  }, []);

  /** Reads the saved status. A failure keeps the one shown. */
  const reload = useCallback(async (): Promise<void> => {
    try {
      const res = await fetch('/api/updates', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { updates?: UpdateStatus };
      if (data.updates) publish(data.updates);
    } catch {
      // Offline or restarting
    }
  }, []);

  const send = useCallback(async (action: UpdateAction): Promise<UpdateResult> => {
    setBusy(true);
    const { data, error } = await post('/api/updates', action);
    setBusy(false);
    if (!data.updates) return { ok: false, error: error ?? 'The request failed.' };
    publish(data.updates);
    return { ok: true, updates: data.updates };
  }, []);

  const setChecksEnabled = useCallback(
    async (enabled: boolean): Promise<UpdateResult> => {
      setBusy(true);
      const { data, error } = await post('/api/settings', { action: 'setUpdateChecks', enabled });
      setBusy(false);
      if (data.settings?.updateChecks === undefined) return { ok: false, error: error ?? 'The setting was not saved.' };
      publish({ ...updates, checksEnabled: data.settings.updateChecks });
      return { ok: true };
    },
    [updates]
  );

  return { updates, busy, reload, send, setChecksEnabled };
}
