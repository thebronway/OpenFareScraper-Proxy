import { redirect } from 'next/navigation';
import { DEFAULT_SETTINGS_TAB, normalizeSettingsTab } from '@/components/settings/settingsTabs';

export const dynamic = 'force-dynamic';

/** The settings layout draws the tabs. This page only sends an unknown or miscased tab to a known one. */
export default async function SettingsTabPage({ params }: { params: Promise<{ tab: string }> }) {
  const { tab } = await params;
  const normalized = normalizeSettingsTab(tab);
  if (normalized !== tab) redirect(`/settings/${normalized ?? DEFAULT_SETTINGS_TAB}`);
  return null;
}
