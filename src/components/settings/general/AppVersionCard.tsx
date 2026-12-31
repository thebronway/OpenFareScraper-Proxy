import type { ComponentType } from 'react';
import { ArrowUpCircle, BookOpen, Coffee, Container, ExternalLink, Globe } from 'lucide-react';
import VersionPill from '@/components/common/VersionPill';
import GitHubIcon from '@/components/shell/GitHubIcon';
import { LINKS } from '@/config/links';
import type { TimeFormat } from '@/config/timeFormat';
import type { useUpdateStatus } from '@/hooks/useUpdateStatus';
import SettingsCard from '../shared/SettingsCard';
import UpdateCheckBar from './UpdateCheckBar';

interface Props {
  version: string;
  updateStatus: ReturnType<typeof useUpdateStatus>;
  timezone: string;
  timeFormat: TimeFormat;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

type Icon = ComponentType<{ className?: string }>;

const RELEASE_LINKS: { href: string; label: string; Icon: Icon }[] = [
  { href: LINKS.website, label: 'Website', Icon: Globe },
  { href: LINKS.releaseNotes, label: 'Release Notes', Icon: BookOpen },
  { href: LINKS.dockerHub, label: 'Docker Hub', Icon: Container },
];

const SUPPORT_LINKS: { href: string; label: string; Icon: Icon; iconClass: string }[] = [
  { href: LINKS.developerWebsite, label: "Developer's Website", Icon: Globe, iconClass: 'text-emerald-400' },
  { href: LINKS.issues, label: 'Report An Issue', Icon: GitHubIcon, iconClass: 'text-purple-400' },
  { href: LINKS.support, label: 'Support OpenFareScraper-Proxy', Icon: Coffee, iconClass: 'text-amber-400' },
];

/** Application Version and Documentation, Help & Support, as in FlightSentry and OpenFareScraper. */
export default function AppVersionCard({ version, updateStatus, timezone, timeFormat, onNotify }: Props) {
  const { latestVersion, updateAvailable } = updateStatus.updates;

  return (
    <SettingsCard className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-gunmetal-border/70">
        <div className="space-y-1">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300">Application Version</h4>
          <div className="flex flex-wrap items-center gap-2.5">
            <VersionPill prefix="OpenFareScraper-Proxy" version={version} latestVersion={latestVersion} />
            {updateAvailable && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-950/70 text-emerald-300 border border-emerald-700/70">
                <ArrowUpCircle className="w-3.5 h-3.5 text-emerald-400" />
                <span>Update available (v{latestVersion})</span>
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {RELEASE_LINKS.map(({ href, label, Icon }) => (
            <a
              key={label}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] sm:min-h-[36px] px-3 py-2 rounded-md bg-gunmetal-canvas border border-gunmetal-border hover:border-slate-500 hover:bg-gunmetal-border/40 text-slate-200 hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <Icon className="w-3.5 h-3.5 text-sky-400" />
              <span>{label}</span>
              <ExternalLink className="w-3 h-3 text-gunmetal-muted" />
            </a>
          ))}
        </div>
      </div>

      <UpdateCheckBar updateStatus={updateStatus} timezone={timezone} timeFormat={timeFormat} onNotify={onNotify} />

      <div>
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2.5">Documentation, Help &amp; Support</h4>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {SUPPORT_LINKS.map(({ href, label, Icon, iconClass }) => (
            <a
              key={label}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] p-3 rounded-md bg-gunmetal-canvas border border-gunmetal-border hover:border-slate-500 hover:bg-gunmetal-border/40 transition-colors flex items-center gap-2.5 text-xs font-semibold text-slate-200 group"
            >
              <Icon className={`w-4 h-4 ${iconClass} group-hover:scale-110 transition-transform`} />
              <span>{label}</span>
              <ExternalLink className="w-3 h-3 text-gunmetal-muted ml-auto" />
            </a>
          ))}
        </div>
      </div>
    </SettingsCard>
  );
}
