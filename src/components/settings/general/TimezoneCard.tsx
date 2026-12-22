'use client';

import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { TIME_FORMATS, type TimeFormat } from '@/config/timeFormat';
import { formatClock } from '@/components/common/statusFormat';
import SettingsCard from '../shared/SettingsCard';

interface Props {
  timezone: string;
  timeFormat: TimeFormat;
  saving: boolean;
  onTimeFormatChange: (next: TimeFormat) => void;
}

const FORMAT_LABELS: Record<TimeFormat, string> = { '12h': '12-Hour (AM/PM)', '24h': '24-Hour' };

/** Application Timezone & Environment Time, as in FlightSentry and OpenFareScraper. */
export default function TimezoneCard({ timezone, timeFormat, saving, onTimeFormatChange }: Props) {
  const [currentTime, setCurrentTime] = useState(() => formatClock(new Date(), timezone, timeFormat));

  useEffect(() => {
    const tick = () => setCurrentTime(formatClock(new Date(), timezone, timeFormat));
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [timezone, timeFormat]);

  return (
    <SettingsCard className="space-y-3">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
        <Clock className="w-4 h-4 text-slate-400" />
        <span>Application Timezone &amp; Environment Time</span>
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
        <div className="p-3 rounded-md bg-gunmetal-canvas border border-gunmetal-border">
          <span className="text-[11px] font-semibold text-gunmetal-muted block uppercase tracking-wider">Configured Timezone</span>
          <span className="text-sm font-bold text-slate-100 font-mono mt-0.5 block">{timezone}</span>
          <span className="text-[10px] text-gunmetal-muted block mt-1">
            Set via Docker container <code className="text-slate-300">TZ</code> environment variable.
          </span>
        </div>

        <div className="p-3 rounded-md bg-gunmetal-canvas border border-gunmetal-border">
          <span className="text-[11px] font-semibold text-gunmetal-muted block uppercase tracking-wider">Current Configured Time</span>
          <span suppressHydrationWarning className="text-sm font-bold text-sky-400 font-mono mt-0.5 block">
            {currentTime}
          </span>
          <span className="text-[10px] text-gunmetal-muted block mt-1">Reference time used for the times shown on this page.</span>
        </div>
      </div>

      <div className="pt-3 border-t border-gunmetal-border/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-slate-200">Time Display Format</p>
          <p className="text-[11px] text-gunmetal-muted mt-0.5">Choose 12-hour (AM/PM) or 24-hour clock format for the times on this page.</p>
        </div>

        <div
          role="group"
          aria-label="Time display format"
          className="inline-flex items-center p-0.5 rounded-lg bg-gunmetal-canvas border border-gunmetal-border self-start sm:self-center flex-shrink-0"
        >
          {TIME_FORMATS.map((value) => {
            const active = timeFormat === value;
            return (
              <button
                key={value}
                type="button"
                disabled={saving}
                aria-pressed={active}
                onClick={() => onTimeFormatChange(value)}
                className={`min-h-[44px] sm:min-h-[34px] px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                  active
                    ? 'bg-gunmetal-border border border-slate-500 text-slate-100 shadow-sm'
                    : 'border border-transparent text-gunmetal-muted hover:text-slate-100 hover:bg-gunmetal-canvas/70'
                }`}
              >
                {FORMAT_LABELS[value]}
              </button>
            );
          })}
        </div>
      </div>
    </SettingsCard>
  );
}
