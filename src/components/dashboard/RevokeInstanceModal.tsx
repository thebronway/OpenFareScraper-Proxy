'use client';

import { AlertTriangle, Trash2, X } from 'lucide-react';
import ModalShell from '@/components/common/ModalShell';

interface Props {
  /** The instance to revoke, or null when the dialog is closed. */
  instanceName: string | null;
  revoking: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Confirms revoking a paired instance, which removes its certificate and closes its connections. */
export default function RevokeInstanceModal({ instanceName, revoking, onConfirm, onCancel }: Props) {
  if (instanceName === null) return null;

  return (
    <ModalShell isOpen onClose={onCancel} tier="tier1" disableEscape={revoking} ariaLabelledBy="revoke-instance-title">
      <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-gunmetal-border flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-lg bg-rose-950/60 border border-rose-800/60 flex-shrink-0">
            <AlertTriangle className="w-5 h-5 text-rose-400" />
          </div>
          <div className="min-w-0">
            <h3 id="revoke-instance-title" className="font-bold text-base text-slate-100 truncate">
              Revoke {instanceName}?
            </h3>
            <p className="text-xs text-gunmetal-muted">Its client certificate is removed from the relay</p>
          </div>
        </div>
        <button
          type="button"
          disabled={revoking}
          onClick={onCancel}
          aria-label="Close modal"
          className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center text-gunmetal-muted hover:text-slate-100 hover:bg-gunmetal-canvas rounded-lg transition-colors flex-shrink-0 cursor-pointer disabled:opacity-45"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
        <div className="bg-rose-950/45 border border-rose-700/70 rounded-lg p-3.5 space-y-2 text-xs text-rose-200 leading-relaxed">
          <p className="font-semibold text-rose-100">{instanceName} can no longer use this relay.</p>
          <p>
            New connections are refused straight away, and open ones are closed within 2 seconds. Other paired instances keep working. To let it back, pair
            it again with a new pairing code.
          </p>
        </div>

        <div className="pt-2 border-t border-gunmetal-border flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={revoking}
            onClick={onCancel}
            className="min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs sm:text-sm font-semibold bg-gunmetal-canvas hover:bg-gunmetal-border text-slate-300 hover:text-white border border-gunmetal-border rounded-lg transition-colors cursor-pointer disabled:opacity-45"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={revoking}
            onClick={onConfirm}
            className="min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs sm:text-sm font-semibold bg-rose-950/60 hover:bg-rose-900/80 text-rose-200 hover:text-white border border-rose-700/80 rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-45 disabled:pointer-events-none"
          >
            <Trash2 className="w-4 h-4" />
            <span>{revoking ? 'Revoking...' : 'Revoke Instance'}</span>
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
