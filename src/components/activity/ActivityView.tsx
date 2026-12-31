import Link from 'next/link';
import { Ban, Globe, MonitorSmartphone, ShieldX } from 'lucide-react';
import { formatData } from '@/components/common/statusFormat';
import { ACTIVITY_RANGES, type ActivityRange } from '@/config/activityRanges';
import type { Usage } from '@/config/dailyLimits';
import { refusalLabel, type ActivityReport } from '@/services/activity/activityReport';
import ActivityCard from './ActivityCard';
import RefreshButton from './RefreshButton';

const count = (value: number) => value.toLocaleString('en-US');
const usage = ({ connections, bytes }: Usage) => [count(connections), formatData(bytes)];

/** How many more hostnames there are than the card lists. */
function moreNote(listed: number, total: number): string {
  return total > listed ? ` Showing the top ${listed} of ${count(total)}.` : '';
}

/** The Activity page: what each instance used, where it went and what the relay refused. */
export default function ActivityView({ range, report }: { range: ActivityRange; report: ActivityReport }) {
  const { totals, instances, reached, refusals, blocked } = report;
  const refused = refusals.reduce((sum, refusal) => sum + refusal.count, 0);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-100">Activity</h1>
        <div className="flex flex-wrap items-center gap-2">
          <nav aria-label="Period" className="flex items-center gap-1 p-1 rounded-lg bg-gunmetal-card border border-gunmetal-border">
            {ACTIVITY_RANGES.map(({ id, label }) => (
              <Link
                key={id}
                href={`/activity?range=${id}`}
                aria-current={id === range.id ? 'page' : undefined}
                className={`min-h-[44px] sm:min-h-[30px] px-3 rounded-md text-xs font-semibold inline-flex items-center transition-colors ${
                  id === range.id ? 'bg-gunmetal-border text-slate-100' : 'text-gunmetal-muted hover:text-slate-100'
                }`}
              >
                {label}
              </Link>
            ))}
          </nav>
          <RefreshButton />
        </div>
      </div>

      <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          ['Connections', count(totals.connections)],
          ['Data', formatData(totals.bytes)],
          ['Refused', count(refused)],
        ].map(([label, value]) => (
          <div key={label} className="p-3.5 rounded-lg bg-gunmetal-card border border-gunmetal-border">
            <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{label}</dt>
            <dd className="mt-1.5 text-sm font-semibold text-slate-100">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <ActivityCard
          title="Paired Instances"
          Icon={MonitorSmartphone}
          empty="No instance used the relay in this period."
          columns={['Instance', 'Connections', 'Data']}
          rows={instances.map((instance) => ({
            key: String(instance.id),
            label: (
              <>
                {instance.name}
                {!instance.paired && <span className="text-gunmetal-muted"> (no longer paired)</span>}
              </>
            ),
            values: usage(instance),
          }))}
        />
        <ActivityCard
          title="Refused Connections"
          Icon={ShieldX}
          empty="No connections were refused in this period."
          columns={['Reason', 'Count']}
          rows={refusals.map(({ reason, count: times }) => ({ key: reason, label: refusalLabel(reason), values: [count(times)] }))}
        />
        <ActivityCard
          title="Domains Reached"
          Icon={Globe}
          badge={count(reached.total)}
          empty="No domains were reached in this period."
          columns={['Domain', 'Connections', 'Data']}
          rows={reached.rows.map((row) => ({ key: row.host, label: row.host, values: usage(row) }))}
          note={`Only domain names are recorded, never full addresses.${moreNote(reached.rows.length, reached.total)}`}
        />
        <ActivityCard
          title="Blocked Domains"
          Icon={Ban}
          badge={count(blocked.total)}
          empty="No domains were blocked in this period."
          columns={['Domain', 'Count']}
          rows={blocked.rows.map(({ host, count: times }) => ({ key: host, label: host, values: [count(times)] }))}
          note={`These are not on the Allowed Sites list. Ad, analytics and autofill domains are expected here, and searches work without them.${moreNote(blocked.rows.length, blocked.total)}`}
        />
      </div>

      <p className="text-xs text-gunmetal-muted leading-relaxed">
        Data counts both directions of this connection: to and from the sites, and to and from OpenFareScraper. History is kept for 30 days. Instances, domains
        reached and refusals are recorded from v0.1.12 on, so the totals can include earlier use that is not listed.
      </p>
    </div>
  );
}
