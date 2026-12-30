'use client';

import { useEffect, useRef, useState } from 'react';
import FloatingToast from '@/components/common/FloatingToast';
import type { TimeFormat } from '@/config/timeFormat';
import { useToast } from '@/hooks/useToast';
import type { StatusReport } from '@/services/status/statusReport';
import PairedInstancesCard, { type PairedInstanceSummary } from './PairedInstancesCard';
import PairingModal from './PairingModal';
import RelayStatusCard from './RelayStatusCard';
import RevokeInstanceModal from './RevokeInstanceModal';
import UsageTodayCard from './UsageTodayCard';
import { useRelayStatus, type ActionResult } from './useRelayStatus';

interface Props {
  initialReport: StatusReport;
  timezone: string;
  timeFormat: TimeFormat;
}

/** The toast after Refresh IP. */
function refreshToast(result: ActionResult): { message: string; type: 'success' | 'error' } {
  const ip = result.report?.publicIp;
  if (result.outcome === 'updated') return { message: `Public IP address: ${ip?.ip}`, type: 'success' };
  if (result.outcome === 'failed') return { message: ip?.error ?? 'The public IP lookup failed.', type: 'error' };
  if (result.outcome === 'too_soon') return { message: 'Checked less than a minute ago. Showing that result.', type: 'success' };
  return { message: 'The public IP lookup is off.', type: 'success' };
}

/** The dashboard: relay status, today's usage, the paired instances and pairing. */
export default function DashboardClient({ initialReport, timezone, timeFormat }: Props) {
  const { report, refreshing, refreshPublicIp, pausing, setPaused, pairingBusy, newCode, createPairingCode, cancelPairingCode, revokeInstance } = useRelayStatus(initialReport);
  const [repairTarget, setRepairTarget] = useState<PairedInstanceSummary | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<PairedInstanceSummary | null>(null);
  const [pairingOpen, setPairingOpen] = useState(false);
  const { toast, showToast, dismissToast, pauseToastTimer, resumeToastTimer } = useToast();

  // Announce an instance that paired, or re-paired with a new certificate, while the page is open
  const knownFingerprints = useRef(new Map(initialReport.pairing.instances.map((instance) => [instance.id, instance.fingerprint])));
  useEffect(() => {
    const known = knownFingerprints.current;
    const added = report.pairing.instances.filter((instance) => !known.has(instance.id));
    const repaired = report.pairing.instances.filter((instance) => known.has(instance.id) && known.get(instance.id) !== instance.fingerprint);
    knownFingerprints.current = new Map(report.pairing.instances.map((instance) => [instance.id, instance.fingerprint]));
    const names = (list: PairedInstanceSummary[]) => list.map((instance) => instance.name).join(', ');
    if (added.length > 0) showToast(`Paired ${names(added)}.`, 'success');
    if (repaired.length > 0) showToast(`Re-paired ${names(repaired)} with a new certificate.`, 'success');
    if (added.length > 0 || repaired.length > 0) setPairingOpen(false);
  }, [report.pairing.instances, showToast]);

  // Close the re-pair modal if the instance is revoked meanwhile, or by another session
  useEffect(() => {
    if (repairTarget && !report.pairing.instances.some((instance) => instance.id === repairTarget.id)) {
      setRepairTarget(null);
      setPairingOpen(false);
    }
  }, [report.pairing.instances, repairTarget]);

  const handleCreateCode = async (instanceName: string, address: string) => {
    const repairing = repairTarget;
    const result = await createPairingCode(instanceName, address, repairing?.id);
    if (result.ok) setRepairTarget(null);
    const created = repairing ? 'Re-pair code created. Paste it into OpenFareScraper.' : 'Pairing code created. Paste it into OpenFareScraper.';
    showToast(result.ok ? created : (result.error ?? 'The pairing code was not created.'), result.ok ? 'success' : 'error');
  };

  const handlePair = () => {
    setRepairTarget(null);
    setPairingOpen(true);
  };

  const handleRepair = (instance: PairedInstanceSummary) => {
    setRepairTarget(instance);
    setPairingOpen(true);
  };

  const handleClosePairing = () => {
    setPairingOpen(false);
    setRepairTarget(null);
  };

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    const result = await revokeInstance(revokeTarget.id);
    const name = revokeTarget.name;
    setRevokeTarget(null);
    showToast(result.ok ? `Revoked ${name}.` : (result.error ?? 'The instance was not revoked.'), result.ok ? 'success' : 'error');
  };

  const handleCancelCode = async () => {
    const result = await cancelPairingCode();
    showToast(result.ok ? 'Pairing code cancelled.' : (result.error ?? 'The pairing code was not cancelled.'), result.ok ? 'success' : 'error');
  };

  const handlePauseChange = async (paused: boolean) => {
    const result = await setPaused(paused);
    const saved = paused ? 'Relay paused. Open connections close within 2 seconds.' : 'Relay resumed.';
    showToast(result.ok ? saved : (result.error ?? 'The change was not saved.'), result.ok ? 'success' : 'error');
  };

  const handleRefresh = async () => {
    const result = await refreshPublicIp();
    const { message, type } = result.ok ? refreshToast(result) : { message: result.error ?? 'The refresh failed.', type: 'error' as const };
    showToast(message, type);
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-100">Dashboard</h1>

      <RelayStatusCard report={report} timezone={timezone} timeFormat={timeFormat} refreshing={refreshing} onRefresh={() => void handleRefresh()} pausing={pausing} onPauseChange={(paused) => void handlePauseChange(paused)} />
      <UsageTodayCard usage={report.usage} timezone={timezone} timeFormat={timeFormat} />
      <PairedInstancesCard
        pairing={report.pairing}
        timezone={timezone}
        timeFormat={timeFormat}
        busy={pairingBusy}
        codeActive={report.pairing.code?.state === 'active'}
        onPair={handlePair}
        onRepair={handleRepair}
        onRevoke={setRevokeTarget}
      />
      <PairingModal
        isOpen={pairingOpen}
        pairing={report.pairing}
        newCode={newCode}
        busy={pairingBusy}
        relayRunning={report.relay.status === 'running'}
        timezone={timezone}
        timeFormat={timeFormat}
        repairTarget={repairTarget}
        onCreate={(instanceName, address) => void handleCreateCode(instanceName, address)}
        onCancel={() => void handleCancelCode()}
        onClose={handleClosePairing}
        onCopied={showToast}
      />
      <RevokeInstanceModal
        instanceName={revokeTarget?.name ?? null}
        revoking={pairingBusy}
        onConfirm={() => void handleRevoke()}
        onCancel={() => setRevokeTarget(null)}
      />
      <FloatingToast toast={toast} onDismiss={dismissToast} onPause={pauseToastTimer} onResume={resumeToastTimer} />
    </div>
  );
}
