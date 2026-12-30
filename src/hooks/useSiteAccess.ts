'use client';

import { useCallback, useState } from 'react';
import { goToLogin } from '@/components/common/signedOut';
import type { SiteAccess } from '@/config/siteAccess';
import type { SaveResult } from './useTimeFormat';

/** Holds which sites the relay may reach and saves a change through POST /api/settings. */
export function useSiteAccess(initial: SiteAccess) {
  const [siteAccess, setSiteAccess] = useState(initial);
  const [saving, setSaving] = useState(false);

  const saveSiteAccess = useCallback(async (next: SiteAccess): Promise<SaveResult> => {
    setSaving(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'setSiteAccess', siteAccess: next }),
      });
      if (res.status === 401) {
        goToLogin();
        return { ok: false, error: 'Signed out.' };
      }
      const data = (await res.json().catch(() => ({}))) as { settings?: { siteAccess?: SiteAccess }; error?: string };
      if (!res.ok || !data.settings?.siteAccess) return { ok: false, error: data.error ?? 'The allowed sites were not saved.' };
      setSiteAccess(data.settings.siteAccess);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error. Check the connection to the relay.' };
    } finally {
      setSaving(false);
    }
  }, []);

  return { siteAccess, saving, saveSiteAccess };
}
