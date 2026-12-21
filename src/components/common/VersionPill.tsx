import { getVersionUpdateSeverity, type VersionUpdateSeverity } from '@/utils/semver';

interface Props {
  version: string;
  /** The latest release on GitHub. Passed in by the update check from v0.1.12. */
  latestVersion?: string | null;
  prefix?: string;
}

/** The version pill from FlightSentry and OpenFareScraper: amber for a minor or patch update, rose for a major one. */
const SEVERITY_STYLES: Record<VersionUpdateSeverity, string> = {
  none: 'bg-gunmetal-canvas border-gunmetal-border text-slate-200',
  patch: 'bg-amber-950/60 border-amber-800/60 text-amber-300',
  minor: 'bg-amber-950/60 border-amber-800/60 text-amber-300',
  major: 'bg-rose-950/60 border-rose-800/60 text-rose-300',
};

export function versionPillTitle(version: string, latestVersion: string | null): string {
  const severity = getVersionUpdateSeverity(version, latestVersion);
  if (severity === 'major' && latestVersion) return `Major update available (v${latestVersion})`;
  if (severity !== 'none' && latestVersion) return `Update available (v${latestVersion})`;
  return `OpenFareScraper-Proxy v${version}`;
}

export default function VersionPill({ version, latestVersion = null, prefix }: Props) {
  const style = SEVERITY_STYLES[getVersionUpdateSeverity(version, latestVersion)];
  return (
    <span title={versionPillTitle(version, latestVersion)} className="inline-flex items-center gap-2.5">
      {prefix && <span className="text-base font-bold text-slate-100 font-mono">{prefix}</span>}
      <span className={`inline-flex items-center rounded-full border font-mono px-2.5 py-0.5 text-xs font-semibold transition-colors ${style}`}>
        v{version}
      </span>
    </span>
  );
}
