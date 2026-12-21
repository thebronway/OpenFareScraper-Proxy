'use client';

import { createPortal } from 'react-dom';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import type { ToastMessage } from '@/hooks/useToast';

interface FloatingToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
  onPause?: () => void;
  onResume?: () => void;
  zIndexClass?: string;
  portal?: boolean;
}

export default function FloatingToast({
  toast,
  onDismiss,
  onPause,
  onResume,
  zIndexClass = 'z-[70]',
  portal = true,
}: FloatingToastProps) {
  if (!toast) return null;

  const content = (
    <div
      role={toast.type === 'error' ? 'alert' : 'status'}
      onMouseEnter={onPause}
      onMouseLeave={onResume}
      onFocus={onPause}
      onBlur={onResume}
      className={`fixed bottom-4 left-4 right-4 sm:left-auto sm:bottom-5 sm:right-5 ${zIndexClass}`}
    >
      <div
        className={`flex items-start gap-3 px-4 py-3 rounded-xl border shadow-2xl shadow-black/80 text-sm font-semibold max-w-full sm:max-w-md ${
          toast.type === 'success'
            ? 'bg-gunmetal-card border-emerald-500/80 text-slate-100 ring-1 ring-emerald-500/40'
            : 'bg-gunmetal-card border-rose-500/80 text-slate-100 ring-1 ring-rose-500/40'
        }`}
      >
        {toast.type === 'success' ? (
          <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0 mt-0.5" />
        ) : (
          <AlertCircle className="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" />
        )}
        <span className="min-w-0 flex-1 break-words">{toast.message}</span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] -mr-1.5 -my-1.5 inline-flex items-center justify-center rounded-lg text-gunmetal-muted hover:text-slate-100 hover:bg-gunmetal-canvas transition-colors flex-shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  if (portal) {
    if (typeof document === 'undefined') return null;
    return createPortal(content, document.body);
  }

  return content;
}