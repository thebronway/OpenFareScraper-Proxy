'use client';

import type { TimeFormat } from '@/config/timeFormat';
import AppVersionCard from './general/AppVersionCard';
import TimezoneCard from './general/TimezoneCard';
import SettingsIntroBanner from './shared/SettingsIntroBanner';

interface Props {
  version: string;
  timezone: string;
  timeFormat: TimeFormat;
  savingTimeFormat: boolean;
  onTimeFormatChange: (next: TimeFormat) => void;
}

/** Application Version, and Application Timezone & Environment Time. */
export default function GeneralTab({ version, timezone, timeFormat, savingTimeFormat, onTimeFormatChange }: Props) {
  return (
    <div className="space-y-6 pt-2">
      <SettingsIntroBanner
        title="Relay Preferences"
        description="See the version this relay runs and where to get help, and the container's timezone and time format."
      />
      <AppVersionCard version={version} />
      <TimezoneCard timezone={timezone} timeFormat={timeFormat} saving={savingTimeFormat} onTimeFormatChange={onTimeFormatChange} />
    </div>
  );
}
