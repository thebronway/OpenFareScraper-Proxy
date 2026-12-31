import { describe, expect, it } from 'vitest';
import { loginPath, sanitizeRedirectPath } from '@/utils/redirect';

describe('sanitizeRedirectPath', () => {
  it('keeps the signed-in pages and the paths below them', () => {
    expect(sanitizeRedirectPath('/dashboard')).toBe('/dashboard');
    expect(sanitizeRedirectPath('/activity?range=7d')).toBe('/activity?range=7d');
    expect(sanitizeRedirectPath('/settings')).toBe('/settings');
    expect(sanitizeRedirectPath('/settings/security')).toBe('/settings/security');
    expect(sanitizeRedirectPath('/settings/general?x=1#top')).toBe('/settings/general?x=1#top');
  });

  it('falls back when nothing was asked for', () => {
    expect(sanitizeRedirectPath(undefined)).toBe('/dashboard');
    expect(sanitizeRedirectPath(null)).toBe('/dashboard');
    expect(sanitizeRedirectPath('')).toBe('/dashboard');
    expect(sanitizeRedirectPath('   ')).toBe('/dashboard');
  });

  it('refuses other sites', () => {
    for (const value of ['https://example.com', '//example.com', '/\\example.com', '\\\\example.com', 'javascript:alert(1)']) {
      expect(sanitizeRedirectPath(value)).toBe('/dashboard');
    }
  });

  it('refuses pages that are not signed-in pages, and look-alikes', () => {
    for (const value of ['/', '/login', '/api/status', '/dashboardx', '/settingsevil', 'dashboard', '/dashboard\\..\\x']) {
      expect(sanitizeRedirectPath(value)).toBe('/dashboard');
    }
  });

  it('refuses control characters', () => {
    expect(sanitizeRedirectPath('/dashboard\n//example.com')).toBe('/dashboard');
    expect(sanitizeRedirectPath('/settings\t')).toBe('/settings');
    expect(sanitizeRedirectPath('/settings/\u0000')).toBe('/dashboard');
  });

  it('uses the given fallback', () => {
    expect(sanitizeRedirectPath('//example.com', '/settings/general')).toBe('/settings/general');
  });
});

describe('loginPath', () => {
  it('leaves out next for the dashboard', () => {
    expect(loginPath()).toBe('/login');
    expect(loginPath('/dashboard')).toBe('/login');
    expect(loginPath('//example.com')).toBe('/login');
  });

  it('carries the page to return to', () => {
    expect(loginPath('/settings/security')).toBe('/login?next=%2Fsettings%2Fsecurity');
  });
});
