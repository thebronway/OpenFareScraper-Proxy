'use client';

import { useEffect, useState } from 'react';
import { Link2, MonitorSmartphone, RefreshCw, Trash2 } from 'lucide-react';
import type { TimeFormat } from '@/config/timeFormat';
import type { StatusReport } from '@/services/status/statusReport';
import { useHydrated } from '@/hooks/useHydrated';
import { formatLastConnected, formatTimestamp, shortFingerprint } from '@/components/common/statusFormat';

export type PairedInstanceSummary = StatusReport['pairing']['instances'][number];

interface Props {
  pairing: StatusReport['pairing'];
  timezone: string;
  timeFormat: TimeFormat;
  busy: boolean;
  /** Whether a pairing code is active, so the button reopens it. */
  codeActive: boolean;
  onPair: () => void;
  onRepair: (instance: PairedInstanceSummary) => void;
  onRevoke: (instance: PairedInstanceSummary) => void;
}

const ICON_BUTTON_CLASS =
  'min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] inline-flex items-center justify-center rounded-md bg-gunmetal-card hover:bg-gunmetal-border border border-gunmetal-border text-slate-300 hover:text-white transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer';

/** Ticks every 30 seconds after hydration, for the "Connected 2m ago" text. Null on the server. */
function useNow(): number | null {
  const hydrated = useHydrated();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return hydrated ? now : null;
}

/** The OpenFareScraper instances trusted on the relay port, by their client certificate. */
export default function PairedInstancesCard({ pairing, timezone, timeFormat, busy, codeActive, onPair, onRepair, onRevoke }: Props) {
  const { instances, maxInstances } = pairing;
  const now = useNow();
  const time = (iso: string) => formatTimestamp(iso, timezone, timeFormat);
  return (
    <section className="bg-gunmetal-card border border-gunmetal-border rounded-lg shadow-sm p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <MonitorSmartphone className="h-4 w-4 text-slate-300" />
        <h3 className="text-sm font-bold text-slate-100">Paired Instances</h3>
        <span className="inline-flex items-center px-2.5 py-0.5 rounded border text-xs font-semibold bg-gunmetal-canvas border-gunmetal-border text-slate-300">
          {instances.length} of {maxInstances}
        </span>
        <button
          type="button"
          onClick={onPair}
          className="ml-auto min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-800/75 hover:bg-slate-700/85 border border-slate-500/80 hover:border-slate-400 text-slate-100 hover:text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer"
        >
          <Link2 className="h-3.5 w-3.5" />
          <span>{codeActive ? 'Show Pairing Code' : 'Pair an Instance'}</span>
        </button>
      </div>

      {instances.length === 0 ? (
        <div className="p-3.5 rounded-lg bg-gunmetal-canvas border border-gunmetal-border">
          <p className="text-sm text-gunmetal-muted">No instances paired yet. Select Pair an Instance to create a pairing code.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {instances.map((instance) => (
            <li
              key={instance.id}
              title={`Paired ${time(instance.pairedAt)}\nCertificate expires ${time(instance.expiresAt)}\nSHA-256 ${instance.fingerprint}`}
              className="px-3.5 py-2.5 rounded-lg bg-gunmetal-canvas border border-gunmetal-border flex items-center justify-between gap-3 min-w-0"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-100 truncate">{instance.name}</p>
                <p className="mt-0.5 text-xs text-gunmetal-muted truncate">
                  <span>
                    {now === null
                      ? instance.lastConnectedAt
                        ? `Connected ${time(instance.lastConnectedAt)}`
                        : 'Never connected'
                      : formatLastConnected(instance.lastConnectedAt, now)}
                  </span>
                  {instance.openConnections !== null && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className={instance.openConnections > 0 ? 'text-emerald-300' : undefined}>{instance.openConnections} open</span>
                    </>
                  )}
                  <span aria-hidden="true"> · </span>
                  <span className="font-mono">{shortFingerprint(instance.fingerprint)}</span>
                </p>
              </div>
              <div className="flex gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onRepair(instance)}
                  aria-label={`Re-pair ${instance.name}`}
                  title="Re-pair with a new certificate"
                  className={ICON_BUTTON_CLASS}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onRevoke(instance)}
                  aria-label={`Revoke ${instance.name}`}
                  title="Revoke"
                  className={`${ICON_BUTTON_CLASS} hover:text-rose-200 hover:bg-rose-950/40 hover:border-rose-800/60`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <p className="text-xs text-gunmetal-muted leading-relaxed">
        Only these certificates can use the relay. Hover over an instance for its paired date, certificate expiry and full fingerprint.
      </p>
    </section>
  );
}
