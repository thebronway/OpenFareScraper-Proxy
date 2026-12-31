import { ArrowUpCircle, BookOpen, Clock, Container, ExternalLink, X } from 'lucide-react';
import { LINKS } from '@/config/links';
import type { UpdateDismissMode } from '@/config/updates';
import { getVersionUpdateSeverity } from '@/utils/semver';

interface Props {
  currentVersion: string;
  latestVersion: string;
  busy: boolean;
  onDismiss: (mode: UpdateDismissMode) => void;
}

const UPDATE_LINKS = [
  { href: LINKS.releaseNotes, label: 'GitHub Release Notes', Icon: BookOpen },
  { href: LINKS.dockerHub, label: 'Docker Hub', Icon: Container },
];
const BUTTON_CLASS =
  'min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md border text-emerald-200 hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer';

export default function UpdateBanner({ currentVersion, latestVersion, busy, onDismiss }: Props) {
  const major = getVersionUpdateSeverity(currentVersion, latestVersion) === 'major';
  return (
    <div
      role="region"
      aria-label="Application update available"
      className="rounded-lg bg-emerald-950/45 border border-emerald-700/65 px-4 py-3 text-emerald-100 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3"
    >
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <ArrowUpCircle className="w-5 h-5 text-emerald-400 flex-shrink-0 mt-0.5 sm:mt-0" />
        <div className="text-xs sm:text-sm min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-emerald-50">Update Available: OpenFareScraper-Proxy v{latestVersion}</span>
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full border font-mono text-xs font-semibold ${
                major ? 'bg-rose-950/60 border-rose-800/60 text-rose-300' : 'bg-amber-950/60 border-amber-800/60 text-amber-300'
              }`}
            >
              Current: v{currentVersion}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-xs">
            {UPDATE_LINKS.map(({ href, label, Icon }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-emerald-300 hover:text-white underline transition-colors"
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 self-end lg:self-center flex-shrink-0">
        <button type="button" disabled={busy} onClick={() => onDismiss('24h')} className={`${BUTTON_CLASS} bg-emerald-950/60 hover:bg-emerald-900/75 border-emerald-700/80`}>
          <Clock className="w-3.5 h-3.5 text-emerald-300" />
          <span>Dismiss for 24 hrs</span>
        </button>
        <button type="button" disabled={busy} onClick={() => onDismiss('forever')} className={`${BUTTON_CLASS} bg-gunmetal-card/80 hover:bg-gunmetal-border border-emerald-800/70`}>
          <X className="w-3.5 h-3.5" />
          <span>Dismiss forever</span>
        </button>
      </div>
    </div>
  );
}
