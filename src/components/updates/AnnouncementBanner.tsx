import { AlertTriangle, ExternalLink, Info, X } from 'lucide-react';
import SafeRichText from '@/components/common/SafeRichText';
import type { Announcement } from '@/services/updates/announcements';

interface Props {
  item: Announcement;
  busy: boolean;
  onDismiss: () => void;
}

const STYLES = {
  warning: {
    Icon: AlertTriangle,
    box: 'bg-amber-950/45 border-amber-700/70 text-amber-100',
    icon: 'text-amber-400',
    link: 'text-amber-300',
    button: 'bg-amber-900/40 hover:bg-amber-800/60 border-amber-700/60 text-amber-200',
  },
  info: {
    Icon: Info,
    box: 'bg-sky-950/45 border-sky-800/65 text-slate-100',
    icon: 'text-sky-400',
    link: 'text-sky-300',
    button: 'bg-sky-900/40 hover:bg-sky-800/60 border-sky-700/60 text-sky-200',
  },
};

export default function AnnouncementBanner({ item, busy, onDismiss }: Props) {
  const { Icon, ...style } = STYLES[item.severity];
  return (
    <div role="region" aria-label={item.title} className={`rounded-lg px-4 py-3 border shadow-sm flex items-start justify-between gap-3 ${style.box}`}>
      <div className="flex items-start gap-3 min-w-0">
        <Icon className={`w-5 h-5 flex-shrink-0 mt-0.5 ${style.icon}`} />
        <div className="text-xs sm:text-sm min-w-0 space-y-1">
          <div className="font-bold text-white">{item.title}</div>
          <p className="text-xs leading-relaxed opacity-95 break-words">
            <SafeRichText text={item.message} />
          </p>
          {item.linkUrl && (
            <a
              href={item.linkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1 text-xs font-semibold underline hover:text-white transition-colors ${style.link}`}
            >
              <span>{item.linkText ?? 'Learn more'}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={onDismiss}
        title="Dismiss announcement"
        aria-label={`Dismiss announcement: ${item.title}`}
        className={`min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] rounded-md border flex items-center justify-center flex-shrink-0 hover:text-white transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer ${style.button}`}
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
