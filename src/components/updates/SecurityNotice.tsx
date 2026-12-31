import { ExternalLink, ShieldAlert } from 'lucide-react';
import SafeRichText from '@/components/common/SafeRichText';
import { LINKS } from '@/config/links';
import type { Announcement } from '@/services/updates/announcements';

/** A security notice has no dismiss button. It goes away after updating. */
export default function SecurityNotice({ item, currentVersion }: { item: Announcement; currentVersion: string }) {
  return (
    <div role="alert" className="rounded-lg px-4 py-3 border shadow-sm bg-rose-950/45 border-rose-700/70 text-rose-100 flex items-start gap-3">
      <ShieldAlert className="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" />
      <div className="text-xs sm:text-sm min-w-0 space-y-1">
        <div className="font-bold text-white">{item.title}</div>
        <p className="text-xs leading-relaxed opacity-95 break-words">
          <SafeRichText text={item.message} />
        </p>
        <p className="text-xs leading-relaxed opacity-95">You have v{currentVersion}. This notice disappears after you update.</p>
        <a
          href={item.linkUrl ?? LINKS.releaseNotes}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs font-semibold underline text-rose-200 hover:text-white transition-colors"
        >
          <span>{item.linkText ?? 'Release Notes'}</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    </div>
  );
}
