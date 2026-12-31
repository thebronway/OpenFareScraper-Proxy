import type { ReactNode } from 'react';
import SettingsForm from '@/components/settings/SettingsForm';
import Footer from '@/components/shell/Footer';
import Navbar from '@/components/shell/Navbar';
import SystemBanners from '@/components/updates/SystemBanners';
import { getSiteAccess, getTimeFormat } from '@/db/adminSettings';
import { getDb } from '@/db/index';
import { requirePageSession } from '@/services/auth/serverSession';
import { getStatusReport } from '@/services/status/statusReport';
import { getUpdateStatus } from '@/services/updates/updateStatus';
import { APP_VERSION } from '@/version';

export const dynamic = 'force-dynamic';

/** Loads the settings once. Switching tabs only changes the URL, so this layout is not fetched again. */
export default async function SettingsLayout({ children }: { children: ReactNode }) {
  const session = await requirePageSession('/settings');
  const db = getDb();
  const report = getStatusReport(db, APP_VERSION, Date.now());
  const updates = getUpdateStatus(db, APP_VERSION, Date.now());

  return (
    <>
      <Navbar />
      <SystemBanners initialUpdates={updates} />
      <main className="flex-grow w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <SettingsForm
          version={report.version}
          initialUpdates={updates}
          timezone={Intl.DateTimeFormat().resolvedOptions().timeZone}
          initialTimeFormat={getTimeFormat(db)}
          initialSiteAccess={getSiteAccess(db)}
          initialDailyLimits={report.usage.limits}
          initialCertificate={report.certificate}
          username={session.username}
        />
        {children}
      </main>
      <Footer initialUpdates={updates} />
    </>
  );
}
