import DashboardClient from '@/components/dashboard/DashboardClient';
import Footer from '@/components/shell/Footer';
import Navbar from '@/components/shell/Navbar';
import { getTimeFormat } from '@/db/adminSettings';
import { getDb } from '@/db/index';
import { requirePageSession } from '@/services/auth/serverSession';
import { getStatusReport } from '@/services/status/statusReport';
import { APP_VERSION } from '@/version';

export const dynamic = 'force-dynamic';

/** The dashboard: relay status, the paired instances and pairing. */
export default async function DashboardPage() {
  await requirePageSession('/dashboard');

  return (
    <>
      <Navbar />
      <main className="flex-grow w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <DashboardClient
          initialReport={getStatusReport(getDb(), APP_VERSION, Date.now())}
          timezone={Intl.DateTimeFormat().resolvedOptions().timeZone}
          timeFormat={getTimeFormat(getDb())}
        />
      </main>
      <Footer />
    </>
  );
}
