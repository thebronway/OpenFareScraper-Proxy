'use client';

import { useRef } from 'react';
import { Copy, KeyRound, RotateCcw } from 'lucide-react';
import type { TimeFormat } from '@/config/timeFormat';
import type { StatusReport } from '@/services/status/statusReport';
import { formatTimestamp } from './statusFormat';

interface Props {
  certificate: StatusReport['certificate'];
  timezone: string;
  timeFormat: TimeFormat;
  replacing: boolean;
  onReplace: () => void;
  onCopied: (message: string, type: 'success' | 'error') => void;
}

const TILE_CLASS = 'p-3.5 rounded-lg bg-gunmetal-canvas border border-gunmetal-border min-w-0';
const TILE_LABEL_CLASS = 'text-[11px] font-bold uppercase tracking-wider text-slate-400';
const SECONDARY_BUTTON_CLASS =
  'min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md text-xs inline-flex items-center justify-center gap-1.5 bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-slate-300 hover:text-white font-semibold transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer';

/** The relay port's TLS certificate: its SHA-256 fingerprint and dates, and a way to replace it. */
export default function RelayCertificateCard({ certificate, timezone, timeFormat, replacing, onReplace, onCopied }: Props) {
  const fingerprintRef = useRef<HTMLParagraphElement>(null);

  const handleCopy = async () => {
    if (!certificate) return;
    // The clipboard API needs HTTPS or localhost. Over plain HTTP, select the text for the browser's own copy.
    if (window.isSecureContext && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(certificate.fingerprint);
        onCopied('Fingerprint copied.', 'success');
        return;
      } catch {
        // Fall through to selecting the text
      }
    }
    const node = fingerprintRef.current;
    const selection = window.getSelection();
    if (!node || !selection) {
      onCopied('Select the fingerprint and copy it.', 'error');
      return;
    }
    const range = document.createRange();
    range.selectNodeContents(node);
    selection.removeAllRanges();
    selection.addRange(range);
    onCopied('Fingerprint selected. Press Ctrl+C (or ⌘C) to copy it.', 'success');
  };

  return (
    <section className="bg-gunmetal-card border border-gunmetal-border rounded-lg shadow-sm p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <KeyRound className="h-4 w-4 text-slate-300" />
          <h3 className="text-sm font-bold text-slate-100">Relay Certificate</h3>
        </div>
        <button
          type="button"
          onClick={onReplace}
          disabled={replacing || !certificate}
          title="Create a new key and certificate for the relay port"
          className={`${SECONDARY_BUTTON_CLASS} hover:text-rose-200 hover:bg-rose-950/40 hover:border-rose-800/60`}
        >
          <RotateCcw className={`h-3.5 w-3.5 ${replacing ? 'animate-spin' : ''}`} />
          {replacing ? 'Replacing...' : 'Replace Certificate'}
        </button>
      </div>

      {certificate ? (
        <>
          <div className={TILE_CLASS}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className={TILE_LABEL_CLASS}>SHA-256 Fingerprint</p>
                <p ref={fingerprintRef} className="mt-1.5 text-sm font-semibold text-slate-100 font-mono break-all select-all">
                  {certificate.fingerprint}
                </p>
              </div>
              <button type="button" onClick={() => void handleCopy()} aria-label="Copy fingerprint" title="Copy fingerprint" className={`${SECONDARY_BUTTON_CLASS} shrink-0`}>
                <Copy className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Copy</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className={TILE_CLASS}>
              <p className={TILE_LABEL_CLASS}>Created</p>
              <p className="mt-1.5 text-sm font-semibold text-slate-100">{formatTimestamp(certificate.createdAt, timezone, timeFormat)}</p>
            </div>
            <div className={TILE_CLASS}>
              <p className={TILE_LABEL_CLASS}>Expires</p>
              <p className="mt-1.5 text-sm font-semibold text-slate-100">{formatTimestamp(certificate.expiresAt, timezone, timeFormat)}</p>
            </div>
          </div>
        </>
      ) : (
        <div className={TILE_CLASS}>
          <p className="text-sm text-gunmetal-muted">Not created yet. The relay creates its certificate when it first starts.</p>
        </div>
      )}

      <p className="text-xs text-gunmetal-muted leading-relaxed">
        The relay port accepts TLS 1.3 only, with this self-signed ECDSA P-256 certificate. OpenFareScraper checks the fingerprint each time it connects, so a
        replaced certificate means every paired instance must pair again.
      </p>
    </section>
  );
}
