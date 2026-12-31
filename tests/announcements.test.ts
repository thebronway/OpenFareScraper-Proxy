import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { activeAnnouncements, announcementsSchema } from '@/services/updates/announcements';

const NOW = Date.parse('2027-01-01T00:00:00Z');
const entry = (over: Record<string, unknown> = {}) => ({ id: 'a', active: true, title: 'T', message: 'M', ...over });
const active = (items: unknown[], dismissed: string[] = [], version = '0.1.13') =>
  activeAnnouncements(JSON.stringify(items), version, dismissed, NOW).map((item) => item.id);

describe('activeAnnouncements', () => {
  it('skips inactive, expired and dismissed ones', () => {
    expect(
      active(
        [
          entry(),
          entry({ id: 'off', active: false }),
          entry({ id: 'old', expiresAt: '2026-12-31T00:00:00Z' }),
          entry({ id: 'later', expiresAt: '2027-02-01T00:00:00Z' }),
          entry({ id: 'gone' }),
        ],
        ['gone']
      )
    ).toEqual(['a', 'later']);
  });

  it('shows one with a maxVersion up to and including that version', () => {
    const items = [entry({ maxVersion: '0.1.13' })];
    expect(active(items, [], '0.1.9')).toEqual(['a']);
    expect(active(items, [], '0.1.13')).toEqual(['a']);
    expect(active(items, [], '0.1.14')).toEqual([]);
  });

  it('keeps a dismissed security notice until the relay is updated', () => {
    const items = [entry({ security: true, maxVersion: '0.1.13' })];
    expect(active(items, ['a'])).toEqual(['a']);
    expect(active(items, ['a'], '0.1.14')).toEqual([]);
  });

  it('treats a security notice without a maxVersion as a normal one', () => {
    const items = [entry({ security: true })];
    expect(activeAnnouncements(JSON.stringify(items), '0.1.13', [], NOW)[0].security).toBe(false);
    expect(active(items, ['a'])).toEqual([]);
  });

  it('returns none for unreadable saved data', () => {
    expect(activeAnnouncements('{bad', '0.1.13', [], NOW)).toEqual([]);
    expect(activeAnnouncements('{}', '0.1.13', [], NOW)).toEqual([]);
  });
});

describe('announcementsSchema', () => {
  it.each([
    ['a script link', { linkUrl: 'javascript:alert(1)' }],
    ['a bad version', { maxVersion: 'latest' }],
    ['a bad date', { expiresAt: 'soon' }],
    ['an empty title', { title: ' ' }],
  ])('refuses %s', (_name, over) => {
    expect(announcementsSchema.safeParse([entry(over)]).success).toBe(false);
  });

  it('accepts the published file, which has no active examples', () => {
    const items = announcementsSchema.parse(JSON.parse(fs.readFileSync('.github/announcements.json', 'utf8')));
    expect(items.filter((item) => item.active && item.id.startsWith('example-'))).toEqual([]);
  });
});
