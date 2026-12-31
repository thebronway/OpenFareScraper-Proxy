import ActivityView from '@/components/activity/ActivityView';
import Footer from '@/components/shell/Footer';
import Navbar from '@/components/shell/Navbar';
import { activityRange } from '@/config/activityRanges';
import { getDb } from '@/db/index';
import { getActivityReport } from '@/services/activity/activityReport';
import { requirePageSession } from '@/services/auth/serverSession';

export const dynamic = 'force-dynamic';

/** What the relay carried and refused, over the period in ?range=. */
export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ range?: string | string[] }> }) {
  const range = activityRange((await searchParams).range);
  await requirePageSession(`/activity?range=${range.id}`);

  return (
    <>
      <Navbar />
      <main className="flex-grow w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <ActivityView range={range} report={getActivityReport(getDb(), range, Date.now())} />
      </main>
      <Footer />
    </>
  );
}
