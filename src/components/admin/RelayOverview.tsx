'use client';

import FloatingToast from '@/components/common/FloatingToast';
import { useToast } from '@/hooks/useToast';
import type { StatusReport } from '@/services/status/statusReport';
import CredentialsCard from './CredentialsCard';
import RelayStatusCard from './RelayStatusCard';
import { useRelayStatus, type ActionResult } from './useRelayStatus';

interface Props {
  initialReport: StatusReport;
  timezone: string;
  username: string;
}

/** The toast after Refresh IP. */
function refreshToast(result: ActionResult): { message: string; type: 'success' | 'error' } {
  const ip = result.report?.publicIp;
  if (result.outcome === 'updated') return { message: `Public IP address: ${ip?.ip}`, type: 'success' };
  if (result.outcome === 'failed') return { message: ip?.error ?? 'The public IP lookup failed.', type: 'error' };
  if (result.outcome === 'too_soon') return { message: 'Checked less than a minute ago. Showing that result.', type: 'success' };
  return { message: 'The public IP lookup is off.', type: 'success' };
}

/** The signed-in page: relay status and the admin credentials. */
export default function RelayOverview({ initialReport, timezone, username }: Props) {
  const { report, refreshing, refreshPublicIp } = useRelayStatus(initialReport);
  const { toast, showToast, dismissToast, pauseToastTimer, resumeToastTimer } = useToast();

  const handleRefresh = async () => {
    const result = await refreshPublicIp();
    const { message, type } = result.ok ? refreshToast(result) : { message: result.error ?? 'The refresh failed.', type: 'error' as const };
    showToast(message, type);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-100">Relay</h1>
        <p className="text-xs text-gunmetal-muted mt-1 leading-relaxed">Manage this OpenFareScraper-Proxy relay.</p>
      </div>

      <RelayStatusCard report={report} timezone={timezone} refreshing={refreshing} onRefresh={() => void handleRefresh()} />
      <CredentialsCard username={username} onSaved={(message) => showToast(message, 'success')} onError={(message) => showToast(message, 'error')} />

      <FloatingToast toast={toast} onDismiss={dismissToast} onPause={pauseToastTimer} onResume={resumeToastTimer} />
    </div>
  );
}
