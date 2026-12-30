'use client';

import Link from 'next/link';
import { AlertTriangle, Gauge } from 'lucide-react';
import { BYTES_PER_MB } from '@/config/dailyLimits';
import type { TimeFormat } from '@/config/timeFormat';
import type { StatusReport } from '@/services/status/statusReport';
import { formatData, formatTimestamp } from '@/components/common/statusFormat';

interface Props {
  usage: StatusReport['usage'];
  timezone: string;
  timeFormat: TimeFormat;
}

/** One measure of today's use, with a bar when it has a limit. */
function UsageMeter({ label, used, limit, format }: { label: string; used: number; limit: number | null; format: (value: number) => string }) {
  const percent = limit === null ? 0 : Math.min(100, Math.floor((used / limit) * 100));
  const color = percent >= 100 ? 'bg-rose-500' : percent >= 80 ? 'bg-amber-400' : 'bg-sky-500';
  return (
    <div className="p-3.5 rounded-lg bg-gunmetal-canvas border border-gunmetal-border min-w-0">
      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
      <p className="mt-1.5 text-sm font-semibold text-slate-100">
        {format(used)}
        <span className="text-xs font-normal text-gunmetal-muted">{limit === null ? ' · no limit' : ` of ${format(limit)}`}</span>
      </p>
      {limit !== null && (
        <div
          role="progressbar"
          aria-label={`${label} used today`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="mt-2.5 w-full bg-gunmetal-card border border-gunmetal-border rounded-full h-2 overflow-hidden"
        >
          <div className={`h-full ${color}`} style={{ width: `${percent}%` }} />
        </div>
      )}
    </div>
  );
}

/** What every paired instance has used today, against the host's daily limits. */
export default function UsageTodayCard({ usage, timezone, timeFormat }: Props) {
  const { limits, today, limitReached } = usage;
  const resets = formatTimestamp(usage.resetsAt, timezone, timeFormat);
  return (
    <section className="bg-gunmetal-card border border-gunmetal-border rounded-lg shadow-sm p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <Gauge className="h-4 w-4 text-slate-300" />
        <h3 className="text-sm font-bold text-slate-100">Usage Today</h3>
        <Link
          href="/settings/limits"
          className="ml-auto min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md text-xs inline-flex items-center justify-center bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-slate-300 hover:text-white font-semibold transition-colors"
        >
          Daily Limits
        </Link>
      </div>

      {limitReached && (
        <div role="alert" className="p-3.5 rounded-lg bg-amber-950/30 border border-amber-800/60 flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
          <p className="text-xs text-amber-200 leading-relaxed">
            {limitReached === 'data'
              ? `The daily data limit is reached. The relay is refusing connections until ${resets}.`
              : `The daily connection limit is reached. The relay is refusing new connections until ${resets}. Open ones continue.`}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <UsageMeter label="Connections" used={today.connections} limit={limits.connections} format={(value) => value.toLocaleString('en-US')} />
        <UsageMeter label="Data" used={today.bytes} limit={limits.dataMb === null ? null : limits.dataMb * BYTES_PER_MB} format={formatData} />
      </div>

      <p className="text-xs text-gunmetal-muted leading-relaxed">
        Data counts both directions of this connection: to and from the sites, and to and from OpenFareScraper. Resets {resets}.
      </p>
    </section>
  );
}
