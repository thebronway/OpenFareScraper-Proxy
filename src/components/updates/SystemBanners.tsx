'use client';

import { useEffect, useState } from 'react';
import { isAnyModalOpen } from '@/components/common/modalState';
import { useUpdateStatus, type UpdateAction } from '@/hooks/useUpdateStatus';
import type { UpdateStatus } from '@/services/updates/updateStatus';
import AnnouncementBanner from './AnnouncementBanner';
import SecurityNotice from './SecurityNotice';
import UpdateBanner from './UpdateBanner';

/** How often an open page reads the saved status. It does not contact GitHub. */
const BANNER_POLL_INTERVAL_MS = 5 * 60 * 1000;

/** Security notices, an available update and announcements, below the navbar as in FlightSentry and OpenFareScraper. */
export default function SystemBanners({ initialUpdates }: { initialUpdates: UpdateStatus }) {
  const { updates, busy, reload, send } = useUpdateStatus(initialUpdates);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // A banner appearing behind an open modal would move the page
    const refresh = () => {
      if (document.visibilityState === 'visible' && !isAnyModalOpen()) void reload();
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    const interval = setInterval(refresh, BANNER_POLL_INTERVAL_MS);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
      clearInterval(interval);
    };
  }, [reload]);

  const dismiss = async (action: UpdateAction) => {
    const result = await send(action);
    setError(result.ok ? null : (result.error ?? 'The notice was not dismissed.'));
  };

  const { latestVersion } = updates;
  const security = updates.announcements.filter((item) => item.security);
  const others = updates.announcements.filter((item) => !item.security);
  if (!updates.showUpdateBanner && updates.announcements.length === 0) return null;

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 space-y-3">
      {security.map((item) => (
        <SecurityNotice key={item.id} item={item} currentVersion={updates.currentVersion} />
      ))}
      {updates.showUpdateBanner && latestVersion && (
        <UpdateBanner
          currentVersion={updates.currentVersion}
          latestVersion={latestVersion}
          busy={busy}
          onDismiss={(mode) => void dismiss({ action: 'dismissUpdate', version: latestVersion, mode })}
        />
      )}
      {others.map((item) => (
        <AnnouncementBanner key={item.id} item={item} busy={busy} onDismiss={() => void dismiss({ action: 'dismissAnnouncement', id: item.id })} />
      ))}
      {error && (
        <p role="alert" className="text-xs text-rose-300">
          {error}
        </p>
      )}
    </div>
  );
}
