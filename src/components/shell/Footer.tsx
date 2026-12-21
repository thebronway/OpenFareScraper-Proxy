import { Coffee, Globe } from 'lucide-react';
import { LINKS } from '@/config/links';
import { APP_VERSION } from '@/version';
import GitHubIcon from './GitHubIcon';

const LINK_CLASS = 'transition-colors flex items-center gap-1.5 font-medium';

export default function Footer() {
  return (
    <footer className="mt-auto py-6 border-t border-gunmetal-border bg-gunmetal-nav">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between text-sm text-gunmetal-muted">
        <div className="mb-4 md:mb-0 flex flex-col items-center md:items-start gap-1">
          <span title={`OpenFareScraper-Proxy v${APP_VERSION}`} className="inline-flex items-center gap-2.5">
            <span className="text-sm font-medium text-gunmetal-muted">OpenFareScraper-Proxy</span>
            <span className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold bg-gunmetal-canvas border-gunmetal-border text-slate-200">
              v{APP_VERSION}
            </span>
          </span>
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
              href={LINKS.github}
              target="_blank"
              rel="noopener noreferrer"
              className={`${LINK_CLASS} hover:text-white`}
            >
              <GitHubIcon className="w-4 h-4" />
              <span>GitHub</span>
            </a>
          </div>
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
