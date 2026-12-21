'use client';

import { MonitorSmartphone } from 'lucide-react';
import type { TimeFormat } from '@/config/timeFormat';
import type { StatusReport } from '@/services/status/statusReport';
import { formatTimestamp } from './statusFormat';

interface Props {
  pairing: StatusReport['pairing'];
  timezone: string;
  timeFormat: TimeFormat;
}

const TILE_LABEL_CLASS = 'text-[11px] font-bold uppercase tracking-wider text-slate-400';

/** The OpenFareScraper instances trusted on the relay port, by their client certificate. */
export default function PairedInstancesCard({ pairing, timezone, timeFormat }: Props) {
  const { instances, maxInstances } = pairing;
  return (
    <section className="bg-gunmetal-card border border-gunmetal-border rounded-lg shadow-sm p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <MonitorSmartphone className="h-4 w-4 text-slate-300" />
        <h3 className="text-sm font-bold text-slate-100">Paired Instances</h3>
        <span className="inline-flex items-center px-2.5 py-0.5 rounded border text-xs font-semibold bg-gunmetal-canvas border-gunmetal-border text-slate-300">
          {instances.length} of {maxInstances}
        </span>
      </div>

      {instances.length === 0 ? (
        <div className="p-3.5 rounded-lg bg-gunmetal-canvas border border-gunmetal-border">
          <p className="text-sm text-gunmetal-muted">No instances paired yet. Create a pairing code below.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {instances.map((instance) => (
            <li key={instance.fingerprint} className="p-3.5 rounded-lg bg-gunmetal-canvas border border-gunmetal-border min-w-0 space-y-3">
              <p className="text-sm font-semibold text-slate-100 break-words">{instance.name}</p>
              <div>
                <p className={TILE_LABEL_CLASS}>Client Certificate SHA-256</p>
                <p className="mt-1 text-xs text-slate-300 font-mono break-all">{instance.fingerprint}</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <p className={TILE_LABEL_CLASS}>Paired</p>
                  <p className="mt-1 text-xs text-slate-300">{formatTimestamp(instance.pairedAt, timezone, timeFormat)}</p>
                </div>
                <div>
                  <p className={TILE_LABEL_CLASS}>Certificate Expires</p>
                  <p className="mt-1 text-xs text-slate-300">{formatTimestamp(instance.expiresAt, timezone, timeFormat)}</p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <p className="text-xs text-gunmetal-muted leading-relaxed">
        Only these certificates are trusted on the relay port. Any other connection is closed straight after the TLS handshake, unless a pairing code is
        active.
      </p>
    </section>
  );
}
