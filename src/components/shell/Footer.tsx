import { Coffee, Globe } from 'lucide-react';
import VersionPill from '@/components/common/VersionPill';
import { LINKS } from '@/config/links';
import type { UpdateStatus } from '@/services/updates/updateStatus';
import { APP_VERSION } from '@/version';
import FooterVersionPill from './FooterVersionPill';

const LINK_CLASS = 'transition-colors flex items-center gap-1.5 font-medium';

/** The login page has no update status, so its version pill stays plain and is not a link. */
export default function Footer({ initialUpdates }: { initialUpdates?: UpdateStatus }) {
  return (
    <footer className="mt-auto py-6 border-t border-gunmetal-border bg-gunmetal-nav">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between text-sm text-gunmetal-muted">
        <div className="mb-4 md:mb-0 flex flex-col items-center md:items-start gap-1">
          {initialUpdates ? (
            <FooterVersionPill initialUpdates={initialUpdates} />
          ) : (
            <VersionPill prefix="OpenFareScraper-Proxy" version={APP_VERSION} size="sm" />
          )}
          <span className="text-xs text-gunmetal-muted">
            Traffic relay for{' '}
            <a
              href={LINKS.openFareScraper}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-white transition-colors underline decoration-gunmetal-border hover:decoration-slate-400"
            >
              OpenFareScraper
            </a>
          </span>
        </div>

        <div className="flex flex-col items-center md:items-end gap-2">
          <div className="flex flex-wrap justify-center md:justify-end items-center gap-x-6 gap-y-2">
            <a
              href={LINKS.website}
              target="_blank"
              rel="noopener noreferrer"
              className={`${LINK_CLASS} hover:text-sky-400`}
            >
              <Globe className="w-4 h-4" />
              <span>OpenFareScraper-Proxy Website</span>
            </a>
            <a
              href={LINKS.support}
              target="_blank"
              rel="noopener noreferrer"
              className={`${LINK_CLASS} hover:text-amber-400`}
            >
              <Coffee className="w-4 h-4" />
              <span>Support OpenFareScraper-Proxy</span>
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
