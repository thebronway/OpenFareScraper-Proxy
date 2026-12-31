'use client';

import VersionPill from '@/components/common/VersionPill';
import { useUpdateStatus } from '@/hooks/useUpdateStatus';
import type { UpdateStatus } from '@/services/updates/updateStatus';

/** The footer's version pill, kept up to date with the banners. */
export default function FooterVersionPill({ initialUpdates }: { initialUpdates: UpdateStatus }) {
  const { updates } = useUpdateStatus(initialUpdates);
  return (
    <VersionPill
      prefix="OpenFareScraper-Proxy"
      version={updates.currentVersion}
      latestVersion={updates.latestVersion}
      href="/settings/general"
      size="sm"
    />
  );
}
