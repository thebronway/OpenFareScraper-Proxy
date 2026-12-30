'use client';

import { Gauge } from 'lucide-react';
import { MAX_DAILY_CONNECTIONS, MAX_DAILY_DATA_MB, SUGGESTED_DAILY_LIMITS, type DailyLimits } from '@/config/dailyLimits';
import type { SaveResult } from '@/hooks/useTimeFormat';
import DailyLimitField from './limits/DailyLimitField';
import SettingsCard from './shared/SettingsCard';
import SettingsIntroBanner from './shared/SettingsIntroBanner';

interface Props {
  dailyLimits: DailyLimits;
  saving: boolean;
  onSave: (next: DailyLimits) => Promise<SaveResult>;
  onNotify: (message: string, type: 'success' | 'error') => void;
}

/** The host's daily limits on connections and data. */
export default function LimitsTab({ dailyLimits, saving, onSave, onNotify }: Props) {
  const save = async (change: Partial<DailyLimits>, name: string): Promise<boolean> => {
    const result = await onSave({ ...dailyLimits, ...change });
    const removed = Object.values(change).every((value) => value === null);
    onNotify(result.ok ? `Daily ${name} limit ${removed ? 'removed' : 'saved'}.` : (result.error ?? 'The limit was not saved.'), result.ok ? 'success' : 'error');
    return result.ok;
  };
  const onInvalid = (message: string) => onNotify(message, 'error');

  return (
    <div className="space-y-6 pt-2">
      <SettingsIntroBanner
        title="Daily Limits"
        description="Limit how much of this internet connection the relay uses each day, across every paired instance. Usage resets at midnight in the container's timezone."
      />
      <SettingsCard className="space-y-4">
        <div className="flex items-center gap-2.5">
          <Gauge className="h-4 w-4 text-slate-300" />
          <h3 className="text-sm font-bold text-slate-100">Daily Limits</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <DailyLimitField
            id="limit-connections"
            label="Connections per Day"
            unit="connections"
            value={dailyLimits.connections}
            suggested={SUGGESTED_DAILY_LIMITS.connections}
            max={MAX_DAILY_CONNECTIONS}
            saving={saving}
            onSave={(connections) => save({ connections }, 'connection')}
            onInvalid={onInvalid}
          />
          <DailyLimitField
            id="limit-data"
            label="Data per Day"
            unit="MB"
            value={dailyLimits.dataMb}
            suggested={SUGGESTED_DAILY_LIMITS.dataMb}
            max={MAX_DAILY_DATA_MB}
            saving={saving}
            onSave={(dataMb) => save({ dataMb }, 'data')}
            onInvalid={onInvalid}
          />
        </div>
        <p className="text-xs text-gunmetal-muted leading-relaxed">
          Leave a limit empty for no limit. Everything the relay carries crosses this connection twice, once to or from the site and once to or from
          OpenFareScraper, and both count as data. At the connection limit, new connections are refused and open ones continue. At the data limit, open ones
          are closed too.
        </p>
      </SettingsCard>
    </div>
  );
}
