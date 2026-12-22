'use client';

import { forwardRef, useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertTriangle, Copy, Link2, Loader2, RefreshCw, X } from 'lucide-react';
import { copyOrSelect } from '@/components/common/copyText';
import type { TimeFormat } from '@/config/timeFormat';
import type { StatusReport } from '@/services/status/statusReport';
import { formatCountdown, formatTimestamp } from './statusFormat';
import type { NewPairingCode } from './useRelayStatus';

interface Props {
  pairing: StatusReport['pairing'];
  newCode: NewPairingCode | null;
  busy: boolean;
  relayRunning: boolean;
  timezone: string;
  timeFormat: TimeFormat;
  /** The paired instance a new code will re-pair, or null to pair a new instance. */
  repairTarget: { id: number; name: string } | null;
  onCreate: (instanceName: string, address: string) => void;
  onCancel: () => void;
  onCancelRepair: () => void;
  onCopied: (message: string, type: 'success' | 'error') => void;
}

const INPUT_CLASS =
  'w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-md bg-gunmetal-canvas border border-gunmetal-border text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-slate-500 disabled:opacity-50';
const LABEL_CLASS = 'block text-xs font-semibold text-slate-300 mb-1.5';
const TILE_CLASS = 'p-3.5 rounded-lg bg-gunmetal-canvas border border-gunmetal-border min-w-0';
const TILE_LABEL_CLASS = 'text-[11px] font-bold uppercase tracking-wider text-slate-400';
const SECONDARY_BUTTON_CLASS =
  'min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md text-xs inline-flex items-center justify-center gap-1.5 bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-slate-300 hover:text-white font-semibold transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer';
const NAME_MAX_LENGTH = 40;

/** Ticks once a second while a code is shown, and returns the time left. */
function useTimeLeft(expiresAt: string | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!expiresAt) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);
  return expiresAt ? Date.parse(expiresAt) - now : 0;
}

/** Creates a one-time pairing or re-pair code for an OpenFareScraper instance, and shows it once. */
const PairingCard = forwardRef<HTMLElement, Props>(function PairingCard(
  { pairing, newCode, busy, relayRunning, timezone, timeFormat, repairTarget, onCreate, onCancel, onCancelRepair, onCopied },
  ref
) {
  const [typedName, setTypedName] = useState('');
  const instanceName = repairTarget ? repairTarget.name : typedName;
  // null until edited, so the field follows the saved or suggested address as it arrives
  const [addressInput, setAddressInput] = useState<string | null>(null);
  const codeRef = useRef<HTMLParagraphElement>(null);
  const address = addressInput ?? pairing.address ?? pairing.suggestedAddress ?? '';
  const [changingAddress, setEditingAddress] = useState(false);
  // The field opens when Change is pressed, or when there is no address to offer
  const editingAddress = changingAddress || address === '';
  // A re-pair replaces a certificate, so the instance limit does not apply to it
  const full = !repairTarget && pairing.instances.length >= pairing.maxInstances;
  const timeLeft = useTimeLeft(newCode?.expiresAt ?? null);
  const code = pairing.code;
  const hiddenActiveCode = !newCode && code?.state === 'active' ? code : null;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (busy || full) return;
    onCreate(instanceName, address);
  };

  const handleCopy = async () => {
    if (!newCode) return;
    const result = await copyOrSelect(newCode.code, codeRef.current);
    if (result === 'copied') onCopied('Pairing code copied.', 'success');
    else if (result === 'selected') onCopied('Pairing code selected. Press Ctrl+C (or ⌘C) to copy it.', 'success');
    else onCopied('Select the pairing code and copy it.', 'error');
  };

  return (
    <section ref={ref} className="bg-gunmetal-card border border-gunmetal-border rounded-lg shadow-sm p-4 sm:p-5 space-y-4 scroll-mt-20">
      <div className="flex items-center gap-2.5">
        <Link2 className="h-4 w-4 text-slate-300" />
        <h3 className="text-sm font-bold text-slate-100">Pair an Instance</h3>
      </div>

      {newCode && code && (
        <div className={`${TILE_CLASS} space-y-3`}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className={TILE_LABEL_CLASS}>
                {code.repair ? 'Re-pair Code' : 'Pairing Code'} for {code.instanceName}
              </p>
              <p ref={codeRef} className="mt-1.5 text-sm font-semibold text-slate-100 font-mono break-all select-all">
                {newCode.code}
              </p>
            </div>
            <button type="button" onClick={() => void handleCopy()} aria-label="Copy pairing code" title="Copy pairing code" className={`${SECONDARY_BUTTON_CLASS} shrink-0`}>
              <Copy className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Copy</span>
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-gunmetal-muted">
              {timeLeft > 0 ? (
                <>
                  Expires in <span className="font-mono text-slate-200">{formatCountdown(timeLeft)}</span>. Works once. Shown only now.
                </>
              ) : (
                'Expired. Create a new code.'
              )}
            </p>
            <button type="button" onClick={onCancel} disabled={busy} className={`${SECONDARY_BUTTON_CLASS} hover:text-rose-200 hover:bg-rose-950/40 hover:border-rose-800/60`}>
              <X className="h-3.5 w-3.5" />
              Cancel Code
            </button>
          </div>
        </div>
      )}

      {hiddenActiveCode && (
        <div className={`${TILE_CLASS} flex flex-wrap items-center justify-between gap-3`}>
          <p className="text-xs text-slate-300 leading-relaxed min-w-0">
            A {hiddenActiveCode.repair ? 're-pair ' : ''}code for {hiddenActiveCode.instanceName} is active until {formatTimestamp(hiddenActiveCode.expiresAt, timezone, timeFormat)}. It was shown once when it
            was created. Create a new code to see one.
          </p>
          <button type="button" onClick={onCancel} disabled={busy} className={`${SECONDARY_BUTTON_CLASS} hover:text-rose-200 hover:bg-rose-950/40 hover:border-rose-800/60`}>
            <X className="h-3.5 w-3.5" />
            Cancel Code
          </button>
        </div>
      )}

      {code?.state === 'locked' && (
        <div role="alert" className="p-3.5 rounded-lg bg-amber-950/45 border border-amber-700/70 flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
          <p className="text-xs text-amber-200 leading-relaxed">
            The code for {code.instanceName} stopped working after {code.failedAttempts} wrong attempts. Create a new code if you still want to pair it.
          </p>
        </div>
      )}

      {!relayRunning && (
        <div role="alert" className="p-3.5 rounded-lg bg-amber-950/45 border border-amber-700/70 flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
          <p className="text-xs text-amber-200 leading-relaxed">The relay is not running, so OpenFareScraper cannot pair with it right now.</p>
        </div>
      )}

      {repairTarget && (
        <div className="p-3.5 rounded-lg bg-sky-950/40 border border-sky-800/60 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <RefreshCw className="h-4 w-4 text-sky-300 shrink-0 mt-0.5" />
            <p className="text-xs text-sky-100 leading-relaxed">
              Re-pairing {repairTarget.name}. The certificate it pairs with replaces the current one. Until then, {repairTarget.name} keeps working with
              its current certificate.
            </p>
          </div>
          <button type="button" onClick={onCancelRepair} disabled={busy} className={SECONDARY_BUTTON_CLASS}>
            <X className="h-3.5 w-3.5" />
            Cancel Re-pair
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label htmlFor="pairing-instance-name" className={LABEL_CLASS}>
            Instance Name *
          </label>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              id="pairing-instance-name"
              type="text"
              autoComplete="off"
              maxLength={NAME_MAX_LENGTH}
              disabled={busy || full}
              readOnly={repairTarget !== null}
              value={instanceName}
              onChange={(e) => setTypedName(e.target.value)}
              placeholder="OpenFareScraper Production"
              className={`${INPUT_CLASS} sm:flex-1 read-only:text-slate-400 read-only:cursor-not-allowed`}
            />
            <button
              type="submit"
              disabled={busy || full || instanceName.trim() === '' || address.trim() === ''}
              className="shrink-0 min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-lg bg-slate-800/75 hover:bg-slate-700/85 border border-slate-500/80 hover:border-slate-400 text-slate-100 hover:text-white font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{busy ? 'Working...' : repairTarget ? 'Create Re-pair Code' : 'Create Pairing Code'}</span>
            </button>
          </div>
        </div>

        {editingAddress ? (
          <div>
            <label htmlFor="pairing-address" className={LABEL_CLASS}>
              Address OpenFareScraper Connects To *
            </label>
            <input
              id="pairing-address"
              type="text"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={300}
              disabled={busy || full}
              value={address}
              onChange={(e) => setAddressInput(e.target.value)}
              placeholder="relay.example.com:4101"
              className={`${INPUT_CLASS} font-mono`}
            />
            <p className="mt-1.5 text-xs text-gunmetal-muted leading-relaxed">
              As host:port. With a forwarded port, use this site&apos;s DDNS name or public IP address and the relay port. A DDNS name keeps working when
              the IP address changes. Over a VPN, use the relay&apos;s VPN address.
            </p>
          </div>
        ) : (
          <p className="text-xs text-gunmetal-muted">
            OpenFareScraper will connect to <span className="font-mono text-slate-200">{address}</span>.{' '}
            <button
              type="button"
              onClick={() => setEditingAddress(true)}
              disabled={busy || full}
              className="font-semibold text-slate-300 hover:text-white underline underline-offset-2 cursor-pointer disabled:opacity-45 disabled:pointer-events-none"
            >
              Change
            </button>
          </p>
        )}

        <p className="text-xs text-gunmetal-muted">
          {full
            ? `The relay has ${pairing.maxInstances} paired instances, the most it allows.`
            : 'The code expires after 15 minutes, works once, and stops working after 5 wrong attempts. A new code replaces the last one.'}
        </p>
      </form>
    </section>
  );
});

export default PairingCard;
