'use client';

import { AlertTriangle, RotateCcw, X } from 'lucide-react';
import ModalShell from '@/components/common/ModalShell';

interface Props {
  isOpen: boolean;
  replacing: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Confirms replacing the relay certificate, which means every paired instance must pair again. */
export default function ReplaceCertificateModal({ isOpen, replacing, onConfirm, onCancel }: Props) {
  if (!isOpen) return null;

  return (
    <ModalShell isOpen={isOpen} onClose={onCancel} tier="tier1" disableEscape={replacing} ariaLabelledBy="replace-certificate-title">
      <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-gunmetal-border flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-lg bg-rose-950/60 border border-rose-800/60 flex-shrink-0">
            <AlertTriangle className="w-5 h-5 text-rose-400" />
          </div>
          <div className="min-w-0">
            <h3 id="replace-certificate-title" className="font-bold text-base text-slate-100 truncate">
              Replace the Relay Certificate?
            </h3>
            <p className="text-xs text-gunmetal-muted">A new key and certificate replace the current ones</p>
          </div>
        </div>
        <button
          type="button"
          disabled={replacing}
          onClick={onCancel}
          aria-label="Close modal"
          className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center text-gunmetal-muted hover:text-slate-100 hover:bg-gunmetal-canvas rounded-lg transition-colors flex-shrink-0 cursor-pointer disabled:opacity-45"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
        <div className="bg-rose-950/45 border border-rose-700/70 rounded-lg p-3.5 space-y-2 text-xs text-rose-200 leading-relaxed">
          <p className="font-semibold text-rose-100">Every paired OpenFareScraper instance must pair again.</p>
          <p>
            Paired instances check the fingerprint when they connect, so they are removed from the relay, along with any active pairing code. Each needs a new
            pairing code. The relay uses the new certificate within 2 seconds and closes their open connections. The current certificate cannot be restored.
          </p>
        </div>

        <div className="pt-2 border-t border-gunmetal-border flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={replacing}
            onClick={onCancel}
            className="min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs sm:text-sm font-semibold bg-gunmetal-canvas hover:bg-gunmetal-border text-slate-300 hover:text-white border border-gunmetal-border rounded-lg transition-colors cursor-pointer disabled:opacity-45"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={replacing}
            onClick={onConfirm}
            className="min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs sm:text-sm font-semibold bg-rose-950/60 hover:bg-rose-900/80 text-rose-200 hover:text-white border border-rose-700/80 rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-45 disabled:pointer-events-none"
          >
            <RotateCcw className={`w-4 h-4 ${replacing ? 'animate-spin' : ''}`} />
            <span>{replacing ? 'Replacing...' : 'Replace Certificate'}</span>
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
