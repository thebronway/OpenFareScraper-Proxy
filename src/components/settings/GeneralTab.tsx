'use client';

import type { TimeFormat } from '@/config/timeFormat';
import type { useUpdateStatus } from '@/hooks/useUpdateStatus';
import AppVersionCard from './general/AppVersionCard';
import TimezoneCard from './general/TimezoneCard';
import SettingsIntroBanner from './shared/SettingsIntroBanner';

interface Props {
  version: string;
  updateStatus: ReturnType<typeof useUpdateStatus>;
  timezone: string;
  timeFormat: TimeFormat;
  savingTimeFormat: boolean;
  onTimeFormatChange: (next: TimeFormat) => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

/** Application Version, and Application Timezone & Environment Time. */
export default function GeneralTab({ version, updateStatus, timezone, timeFormat, savingTimeFormat, onTimeFormatChange, onNotify }: Props) {
  return (
    <div className="space-y-6 pt-2">
      <SettingsIntroBanner
        title="Relay Preferences"
        description="See the version this relay runs, check for updates and find help, and the container's timezone and time format."
      />
      <AppVersionCard version={version} updateStatus={updateStatus} timezone={timezone} timeFormat={timeFormat} onNotify={onNotify} />
      <TimezoneCard timezone={timezone} timeFormat={timeFormat} saving={savingTimeFormat} onTimeFormatChange={onTimeFormatChange} />
    </div>
  );
}
