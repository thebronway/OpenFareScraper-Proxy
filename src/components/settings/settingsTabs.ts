export type SettingsTabId = 'general' | 'limits' | 'security';

export interface SettingsTabDefinition {
  id: SettingsTabId;
  label: string;
}

export const DEFAULT_SETTINGS_TAB: SettingsTabId = 'general';

export const SETTINGS_TABS: SettingsTabDefinition[] = [
  { id: 'general', label: 'General' },
  { id: 'limits', label: 'Limits' },
  { id: 'security', label: 'Security' },
];

export function isValidSettingsTab(value?: string | null): value is SettingsTabId {
  if (!value) return false;
  return SETTINGS_TABS.some((tab) => tab.id === value);
}

/** The tab named in a URL segment, ignoring case and spaces, or null for an unknown one. */
export function normalizeSettingsTab(value?: string | null): SettingsTabId | null {
  if (!value) return null;
  const cleaned = value.trim().toLowerCase();
  return isValidSettingsTab(cleaned) ? cleaned : null;
}

/** The tab for a page path such as /settings/security, or the first tab for anything else. */
export function settingsTabFromPath(pathname: string): SettingsTabId {
  const segments = pathname.split('/').filter(Boolean);
  return (segments[0] === 'settings' ? normalizeSettingsTab(segments[1]) : null) ?? DEFAULT_SETTINGS_TAB;
}
