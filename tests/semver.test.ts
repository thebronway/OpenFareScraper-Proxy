import { describe, expect, it } from 'vitest';
import { versionPillTitle } from '@/components/common/VersionPill';
import { compareSemver, getVersionUpdateSeverity, isNewerVersion } from '@/utils/semver';

describe('compareSemver', () => {
  it('compares major, minor and patch, ignoring a leading v', () => {
    expect(compareSemver('0.1.3', '0.1.2')).toBe(1);
    expect(compareSemver('v0.1.3', '0.1.3')).toBe(0);
    expect(compareSemver('0.1.10', '0.1.9')).toBe(1);
    expect(compareSemver('0.2.0', '1.0.0')).toBe(-1);
    expect(compareSemver('garbage', '0.1.0')).toBe(0);
    expect(isNewerVersion('0.1.4', '0.1.3')).toBe(true);
  });
});

describe('getVersionUpdateSeverity', () => {
  it.each([
    ['0.1.3', null, 'none'],
    ['0.1.3', '0.1.3', 'none'],
    ['0.1.3', '0.1.2', 'none'],
    ['0.1.3', '0.1.4', 'patch'],
    ['0.1.3', '0.2.0', 'minor'],
    ['0.1.3', '1.0.0', 'major'],
    ['0.1.3', 'bad', 'none'],
  ])('%s with latest %s is %s', (current, latest, severity) => {
    expect(getVersionUpdateSeverity(current, latest)).toBe(severity);
  });
});

describe('versionPillTitle', () => {
  it('names the update when one is available', () => {
    expect(versionPillTitle('0.1.3', null)).toBe('OpenFareScraper-Proxy v0.1.3');
    expect(versionPillTitle('0.1.3', '0.1.4')).toBe('Update available (v0.1.4)');
    expect(versionPillTitle('0.1.3', '1.0.0')).toBe('Major update available (v1.0.0)');
  });
});
