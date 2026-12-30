'use client';

import type { ReactNode } from 'react';
import { Activity, AlertCircle, Pause, Play, RefreshCw } from 'lucide-react';
import type { TimeFormat } from '@/config/timeFormat';
import type { StatusReport } from '@/services/status/statusReport';
import { formatTimestamp, formatUptime, lookupHost } from '@/components/common/statusFormat';

interface Props {
  report: StatusReport;
  timezone: string;
  timeFormat: TimeFormat;
  refreshing: boolean;
  onRefresh: () => void;
  pausing: boolean;
  onPauseChange: (paused: boolean) => void;
}

const RELAY_STATE = {
  running: { label: 'Running', className: 'bg-emerald-950/60 text-emerald-300 border-emerald-800/60', dot: 'bg-emerald-400' },
  stale: { label: 'Not Responding', className: 'bg-amber-950/60 text-amber-300 border-amber-800/60', dot: 'bg-amber-400' },
  paused: { label: 'Paused', className: 'bg-amber-950/60 text-amber-300 border-amber-800/60', dot: 'bg-amber-400' },
  missing: { label: 'Not Started', className: 'bg-rose-950/60 text-rose-300 border-rose-800/60', dot: 'bg-rose-400' },
} as const;

function StatTile({ label, value, detail }: { label: string; value: ReactNode; detail?: ReactNode }) {
  return (
    <div className="p-3.5 rounded-lg bg-gunmetal-canvas border border-gunmetal-border min-w-0">
      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
      <p className="mt-1.5 text-sm font-semibold text-slate-100 truncate">{value}</p>
      {detail && <p className="mt-1 text-xs text-gunmetal-muted leading-relaxed break-words">{detail}</p>}
    </div>
  );
}

/** Relay state and the pause switch, uptime, paired instances, open connections, and the public IP address the relay's traffic leaves from. */
export default function RelayStatusCard({ report, timezone, timeFormat, refreshing, onRefresh, pausing, onPauseChange }: Props) {
  const { paused } = report.usage;
  const state = RELAY_STATE[paused && report.relay.status === 'running' ? 'paused' : report.relay.status];
  const { lookup, publicIp } = report;
  const host = lookupHost(publicIp?.serviceUrl ?? null);
  const { pairing } = report;
  const pairingCode = pairing.code?.state === 'active' ? pairing.code : null;
  const openConnections = report.relay.openConnections;
  const instancesWithOpen = pairing.instances.filter((instance) => (instance.openConnections ?? 0) > 0).length;

  let ipValue: ReactNode;
  let ipDetail: ReactNode;
  if (!lookup.enabled) {
    ipValue = <span className="text-gunmetal-muted">Lookup Off</span>;
    ipDetail = 'Turned off with PUBLIC_IP_LOOKUP=false.';
  } else if (publicIp?.ip) {
    ipValue = <span className="font-mono">{publicIp.ip}</span>;
    ipDetail = `Checked ${formatTimestamp(publicIp.checkedAt, timezone, timeFormat)}${host ? ` via ${host}` : ''}`;
  } else {
    ipValue = <span className="text-gunmetal-muted">{publicIp?.error ? 'Unknown' : 'Checking...'}</span>;
  }

  return (
    <section className="bg-gunmetal-card border border-gunmetal-border rounded-lg shadow-sm p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Activity className="h-4 w-4 text-slate-300" />
          <h3 className="text-sm font-bold text-slate-100">Relay Status</h3>
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border text-xs font-semibold ${state.className}`}>
            <span className={`h-2 w-2 rounded-full shrink-0 ${state.dot}`} />
            {state.label}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onPauseChange(!paused)}
            disabled={pausing}
            title={paused ? 'Let paired instances use the relay again' : 'Refuse new connections and close open ones'}
            className={`min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md text-xs inline-flex items-center justify-center gap-1.5 border font-semibold transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer ${
              paused
                ? 'bg-emerald-950/60 hover:bg-emerald-900/75 border-emerald-700/80 text-emerald-200'
                : 'bg-amber-950/60 hover:bg-amber-900/75 border-amber-700/80 text-amber-200'
            }`}
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            {paused ? 'Resume Relay' : 'Pause Relay'}
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing || !lookup.enabled}
            title={lookup.enabled ? 'Look up the public IP address again' : 'The public IP lookup is turned off'}
            className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md text-xs inline-flex items-center justify-center gap-1.5 bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-slate-300 hover:text-white font-semibold transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Refreshing...' : 'Refresh IP'}
          </button>
        </div>
      </div>

      {paused && (
        <p role="status" className="p-3.5 rounded-lg bg-amber-950/30 border border-amber-800/60 text-xs text-amber-200 leading-relaxed">
          The relay is paused. It refuses new connections and stays paused after a restart, until you resume it. Pairing still works.
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile
          label="Paired Instances"
          value={`${pairing.instances.length} of ${pairing.maxInstances}`}
          detail={
            pairingCode
              ? `Pairing code for ${pairingCode.instanceName} active until ${formatTimestamp(pairingCode.expiresAt, timezone, timeFormat)}`
              : pairing.instances.length === 0
                ? 'None yet. Create a pairing code below.'
                : 'Trusted on the relay port by their client certificate.'
          }
        />
        <StatTile
          label="Relay Uptime"
          value={report.relay.uptimeSeconds === null ? <span className="text-gunmetal-muted">—</span> : formatUptime(report.relay.uptimeSeconds)}
          detail={
            report.relay.status === 'running'
              ? `Started ${formatTimestamp(report.relay.startedAt, timezone, timeFormat)}`
              : report.relay.lastSeenAt
                ? `Last seen ${formatTimestamp(report.relay.lastSeenAt, timezone, timeFormat)}`
                : 'The relay has not reported yet.'
          }
        />
        <StatTile
          label="Open Connections"
          value={openConnections === null ? <span className="text-gunmetal-muted">—</span> : openConnections}
          detail={
            openConnections === null
              ? 'Shown while the relay is running.'
              : openConnections === 0
                ? 'No tunnels open now.'
                : `From ${instancesWithOpen} ${instancesWithOpen === 1 ? 'instance' : 'instances'}.`
          }
        />
        <StatTile label="Public IP Address" value={ipValue} detail={ipDetail} />
      </div>

      {lookup.enabled && publicIp?.error && (
        <div role="alert" className="p-3.5 rounded-lg bg-rose-950/45 border border-rose-700/70 flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
          <p className="text-xs text-rose-200 leading-relaxed min-w-0 break-words">
            Last lookup failed at {formatTimestamp(publicIp.lastAttemptAt, timezone, timeFormat)}: {publicIp.error}
            {publicIp.ip && ' The address shown is from the last successful lookup.'}
          </p>
        </div>
      )}

      <p className="text-xs text-gunmetal-muted leading-relaxed">
        The relay carries HTTPS for paired instances only, to public addresses on port 443. Each open connection is a tunnel to one site.
      </p>
    </section>
  );
}
