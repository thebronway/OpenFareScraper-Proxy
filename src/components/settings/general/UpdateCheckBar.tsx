'use client';

import { useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { formatTimestamp } from '@/components/common/statusFormat';
import type { TimeFormat } from '@/config/timeFormat';
import type { useUpdateStatus } from '@/hooks/useUpdateStatus';

interface Props {
  updateStatus: ReturnType<typeof useUpdateStatus>;
  timezone: string;
  timeFormat: TimeFormat;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

/** The 24-hour check setting, the last result and Check Now, as in FlightSentry and OpenFareScraper. */
export default function UpdateCheckBar({ updateStatus, timezone, timeFormat, onNotify }: Props) {
  const { updates, busy, send, setChecksEnabled } = updateStatus;
  const [checking, setChecking] = useState(false);

  const handleToggle = async (enabled: boolean) => {
    const result = await setChecksEnabled(enabled);
    if (!result.ok) onNotify(result.error ?? 'The setting was not saved.', 'error');
    else onNotify(enabled ? 'The relay now checks GitHub every 24 hours.' : 'The relay no longer checks GitHub automatically.', 'success');
  };

  const handleCheckNow = async () => {
    setChecking(true);
    const { updates: next, error } = await send({ action: 'checkNow' });
    setChecking(false);
    if (!next) onNotify(error ?? 'The update check failed.', 'error');
    else if (next.error) onNotify(`The update check failed. ${next.error}`, 'error');
    else if (next.updateAvailable) onNotify(`Update available: OpenFareScraper-Proxy v${next.latestVersion}`, 'success');
    else onNotify(`Up to date (v${next.currentVersion})`, 'success');
  };

  return (
    <div className="p-3 rounded-md bg-gunmetal-canvas border border-gunmetal-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <label className="min-h-[44px] sm:min-h-0 flex items-start gap-2.5 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={updates.checksEnabled}
          disabled={busy}
          onChange={(event) => void handleToggle(event.target.checked)}
          className="w-4 h-4 mt-0.5 accent-slate-500 rounded cursor-pointer"
        />
        <span className="text-xs">
          <span className="font-semibold text-slate-200 block">Check GitHub for updates &amp; announcements every 24 hours</span>
          <span className="text-gunmetal-muted block mt-0.5">
            {updates.checkedAt ? `Last checked: ${formatTimestamp(updates.checkedAt, timezone, timeFormat)}` : 'Not checked yet'}
            {updates.latestVersion ? ` · Latest on GitHub: v${updates.latestVersion}` : ''}
          </span>
          {updates.error && <span className="text-amber-300 block mt-0.5">The last check failed. {updates.error}</span>}
        </span>
      </label>

      <button
        type="button"
        disabled={busy}
        onClick={() => void handleCheckNow()}
        className="self-start sm:self-center min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md bg-gunmetal-card hover:bg-gunmetal-border border border-gunmetal-border text-xs font-semibold text-slate-200 hover:text-white inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer flex-shrink-0"
      >
        {checking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5 text-sky-400" />}
        <span>{checking ? 'Checking...' : 'Check Now'}</span>
      </button>
    </div>
  );
}
