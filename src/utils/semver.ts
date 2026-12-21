/** Version comparison, copied from OpenFareScraper for the version pill and the v0.1.12 update check. */
function parseSemver(raw: string): [number, number, number] | null {
  const cleaned = raw.trim().replace(/^v/i, '');
  const match = cleaned.match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;

  for (let i = 0; i < 3; i++) {
    if (pa[i] > pb[i]) return 1;
    if (pa[i] < pb[i]) return -1;
  }
  return 0;
}

export function isNewerVersion(candidate: string, current: string): boolean {
  return compareSemver(candidate, current) > 0;
}

export function isVersionAtMost(current: string, maxVersion: string): boolean {
  return compareSemver(current, maxVersion) <= 0;
}

export type VersionUpdateSeverity = 'none' | 'patch' | 'minor' | 'major';

export function getVersionUpdateSeverity(
  currentVersion: string,
  latestVersion?: string | null
): VersionUpdateSeverity {
  if (!latestVersion) return 'none';
  const current = parseSemver(currentVersion);
  const latest = parseSemver(latestVersion);
  if (!current || !latest) return 'none';
  if (compareSemver(latestVersion, currentVersion) <= 0) return 'none';

  if (latest[0] > current[0]) return 'major';
  if (latest[1] > current[1]) return 'minor';
  return 'patch';
}