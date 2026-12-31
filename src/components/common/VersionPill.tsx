import Link from 'next/link';
import { getVersionUpdateSeverity, type VersionUpdateSeverity } from '@/utils/semver';

interface Props {
  version: string;
  /** The latest version on GitHub, from the update check. */
  latestVersion?: string | null;
  prefix?: string;
  /** Makes the pill a link. */
  href?: string;
  size?: 'sm' | 'md';
}

/** The version pill from FlightSentry and OpenFareScraper: amber for a minor or patch update, rose for a major one. */
const SEVERITY_STYLES: Record<VersionUpdateSeverity, string> = {
  none: 'bg-gunmetal-canvas border-gunmetal-border text-slate-200',
  patch: 'bg-amber-950/60 border-amber-800/60 text-amber-300',
  minor: 'bg-amber-950/60 border-amber-800/60 text-amber-300',
  major: 'bg-rose-950/60 border-rose-800/60 text-rose-300',
};

const HOVER_STYLES: Record<VersionUpdateSeverity, string> = {
  none: 'hover:border-slate-500 hover:text-white hover:bg-gunmetal-border/60',
  patch: 'hover:bg-amber-900/70 hover:border-amber-700/80 hover:text-amber-100',
  minor: 'hover:bg-amber-900/70 hover:border-amber-700/80 hover:text-amber-100',
  major: 'hover:bg-rose-900/75 hover:border-rose-700/80 hover:text-rose-100',
};

const PREFIX_STYLES = {
  sm: 'text-sm font-medium text-gunmetal-muted group-hover:text-white transition-colors',
  md: 'text-base font-bold text-slate-100 font-mono',
};

export function versionPillTitle(version: string, latestVersion: string | null): string {
  const severity = getVersionUpdateSeverity(version, latestVersion);
  if (severity === 'major' && latestVersion) return `Major update available (v${latestVersion})`;
  if (severity !== 'none' && latestVersion) return `Update available (v${latestVersion})`;
  return `OpenFareScraper-Proxy v${version}`;
}

export default function VersionPill({ version, latestVersion = null, prefix, href, size = 'md' }: Props) {
  const severity = getVersionUpdateSeverity(version, latestVersion);
  const title = versionPillTitle(version, latestVersion);
  const content = (
    <>
      {prefix && <span className={PREFIX_STYLES[size]}>{prefix}</span>}
      <span
        className={`inline-flex items-center rounded-full border font-mono px-2.5 py-0.5 text-xs font-semibold transition-colors ${SEVERITY_STYLES[severity]} ${
          href ? HOVER_STYLES[severity] : ''
        }`}
      >
        v{version}
      </span>
    </>
  );
  if (href) {
    return (
      <Link href={href} title={title} className="group inline-flex items-center gap-2.5">
        {content}
      </Link>
    );
  }
  return (
    <span title={title} className="inline-flex items-center gap-2.5">
      {content}
    </span>
  );
}
