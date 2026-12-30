import { describe, expect, it } from 'vitest';
import { normalizeSettingsTab, settingsTabFromPath } from '@/components/settings/settingsTabs';

describe('normalizeSettingsTab', () => {
  it('accepts the known tabs, ignoring case and spaces', () => {
    expect(normalizeSettingsTab('general')).toBe('general');
    expect(normalizeSettingsTab('limits')).toBe('limits');
    expect(normalizeSettingsTab('security')).toBe('security');
    expect(normalizeSettingsTab(' Security ')).toBe('security');
  });

  it('returns null for an unknown or missing tab', () => {
    for (const value of [undefined, null, '', 'about', 'data', '../general', 'general/x']) {
      expect(normalizeSettingsTab(value)).toBeNull();
    }
  });
});

describe('settingsTabFromPath', () => {
  it('reads the tab from a settings path', () => {
    expect(settingsTabFromPath('/settings/security')).toBe('security');
    expect(settingsTabFromPath('/settings/general/')).toBe('general');
  });

  it('falls back to the first tab', () => {
    expect(settingsTabFromPath('/settings')).toBe('general');
    expect(settingsTabFromPath('/settings/unknown')).toBe('general');
    expect(settingsTabFromPath('/dashboard/security')).toBe('general');
  });
});
