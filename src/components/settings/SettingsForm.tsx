'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import FloatingToast from '@/components/common/FloatingToast';
import type { DailyLimits } from '@/config/dailyLimits';
import type { SiteAccess } from '@/config/siteAccess';
import type { TimeFormat } from '@/config/timeFormat';
import { useDailyLimits } from '@/hooks/useDailyLimits';
import { useSiteAccess } from '@/hooks/useSiteAccess';
import { useTimeFormat } from '@/hooks/useTimeFormat';
import { useToast } from '@/hooks/useToast';
import { useUpdateStatus } from '@/hooks/useUpdateStatus';
import type { StatusReport } from '@/services/status/statusReport';
import type { UpdateStatus } from '@/services/updates/updateStatus';
import GeneralTab from './GeneralTab';
import LimitsTab from './LimitsTab';
import SecurityTab from './SecurityTab';
import { useCertificate } from './security/useCertificate';
import { DEFAULT_SETTINGS_TAB, normalizeSettingsTab, SETTINGS_TABS, settingsTabFromPath, type SettingsTabId } from './settingsTabs';

interface Props {
  version: string;
  initialUpdates: UpdateStatus;
  timezone: string;
  initialTimeFormat: TimeFormat;
  initialSiteAccess: SiteAccess;
  initialDailyLimits: DailyLimits;
  initialCertificate: StatusReport['certificate'];
  username: string;
}

/** The settings page: URL-routed tabs that switch without reloading the page, as in OpenFareScraper. */
export default function SettingsForm({ version, initialUpdates, timezone, initialTimeFormat, initialSiteAccess, initialDailyLimits, initialCertificate, username }: Props) {
  const params = useParams<{ tab?: string }>();
  const resolvedTab = normalizeSettingsTab(params?.tab) ?? DEFAULT_SETTINGS_TAB;
  const [activeTab, setActiveTab] = useState<SettingsTabId>(resolvedTab);
  const { timeFormat, saving, saveTimeFormat } = useTimeFormat(initialTimeFormat);
  const { siteAccess, saving: savingSiteAccess, saveSiteAccess } = useSiteAccess(initialSiteAccess);
  const { dailyLimits, saving: savingDailyLimits, saveDailyLimits } = useDailyLimits(initialDailyLimits);
  const { certificate, replacing, replaceCertificate } = useCertificate(initialCertificate);
  const updateStatus = useUpdateStatus(initialUpdates);
  const { toast, showToast, dismissToast, pauseToastTimer, resumeToastTimer } = useToast();

  useEffect(() => {
    setActiveTab(resolvedTab);
  }, [resolvedTab]);

  useEffect(() => {
    const handlePopState = () => setActiveTab(settingsTabFromPath(window.location.pathname));
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleTabChange = (nextTab: SettingsTabId) => {
    if (nextTab === activeTab) return;
    setActiveTab(nextTab);
    window.history.pushState(null, '', `/settings/${nextTab}`);
  };

  const handleTimeFormatChange = async (next: TimeFormat) => {
    if (saving || next === timeFormat) return;
    const result = await saveTimeFormat(next);
    showToast(result.ok ? `Times now show in ${next === '24h' ? '24-hour' : '12-hour'} format.` : (result.error ?? 'The time format was not saved.'), result.ok ? 'success' : 'error');
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-100">Settings</h1>

      <div className="w-full bg-gunmetal-card p-4 sm:p-6 rounded-lg shadow-sm border border-gunmetal-border space-y-5 sm:space-y-6">
        <div
          role="tablist"
          aria-label="Settings sections"
          className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:gap-0 bg-gunmetal-canvas/70 sm:bg-transparent border border-gunmetal-border sm:border-0 sm:border-b sm:border-gunmetal-border p-1.5 sm:p-0 rounded-lg sm:rounded-none"
        >
          {SETTINGS_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => handleTabChange(tab.id)}
              className={`min-h-[44px] px-3 sm:px-4 py-2 sm:py-2.5 font-medium text-xs sm:text-sm rounded-md sm:rounded-none transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-gunmetal-border sm:bg-transparent sm:border-b-2 sm:border-slate-300 text-slate-100 font-semibold shadow-sm sm:shadow-none'
                  : 'text-gunmetal-muted hover:text-slate-300 hover:bg-gunmetal-card/60 sm:hover:bg-transparent'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'general' && (
          <GeneralTab
            version={version}
            updateStatus={updateStatus}
            timezone={timezone}
            timeFormat={timeFormat}
            savingTimeFormat={saving}
            onTimeFormatChange={(next) => void handleTimeFormatChange(next)}
            onNotify={showToast}
          />
        )}

        {activeTab === 'limits' && (
          <LimitsTab dailyLimits={dailyLimits} saving={savingDailyLimits} onSave={saveDailyLimits} onNotify={showToast} />
        )}

        {activeTab === 'security' && (
          <SecurityTab
            certificate={certificate}
            replacing={replacing}
            onReplaceCertificate={replaceCertificate}
            siteAccess={siteAccess}
            savingSiteAccess={savingSiteAccess}
            onSaveSiteAccess={saveSiteAccess}
            username={username}
            timezone={timezone}
            timeFormat={timeFormat}
            onNotify={showToast}
          />
        )}
      </div>

      <FloatingToast toast={toast} onDismiss={dismissToast} onPause={pauseToastTimer} onResume={resumeToastTimer} />
    </div>
  );
}
