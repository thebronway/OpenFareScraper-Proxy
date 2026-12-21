import type { ComponentType } from 'react';
import { BookOpen, Coffee, Container, ExternalLink, Globe } from 'lucide-react';
import VersionPill from '@/components/common/VersionPill';
import GitHubIcon from '@/components/shell/GitHubIcon';
import { LINKS } from '@/config/links';

interface Props {
  version: string;
  /** The latest release on GitHub, from the update check in v0.1.12. */
  latestVersion?: string | null;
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
export default function AppVersionCard({ version, latestVersion = null }: Props) {
  return (
    <section className="bg-gunmetal-card border border-gunmetal-border rounded-lg shadow-sm p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-gunmetal-border/70">
        <div className="space-y-1">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300">Application Version</h4>
          <VersionPill prefix="OpenFareScraper-Proxy" version={version} latestVersion={latestVersion} />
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
    </section>
  );
}
