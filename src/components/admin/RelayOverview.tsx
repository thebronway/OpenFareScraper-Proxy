'use client';

import { useEffect, useRef, useState } from 'react';
import FloatingToast from '@/components/common/FloatingToast';
import type { TimeFormat } from '@/config/timeFormat';
import { useToast } from '@/hooks/useToast';
import type { StatusReport } from '@/services/status/statusReport';
import AppVersionCard from './AppVersionCard';
import CredentialsCard from './CredentialsCard';
import PairedInstancesCard, { type PairedInstanceSummary } from './PairedInstancesCard';
import PairingCard from './PairingCard';
import RelayCertificateCard from './RelayCertificateCard';
import RelayStatusCard from './RelayStatusCard';
import ReplaceCertificateModal from './ReplaceCertificateModal';
import RevokeInstanceModal from './RevokeInstanceModal';
import TimezoneCard from './TimezoneCard';
import { useRelayStatus, type ActionResult } from './useRelayStatus';
import { useTimeFormat } from './useTimeFormat';

interface Props {
  initialReport: StatusReport;
  timezone: string;
  initialTimeFormat: TimeFormat;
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

/** The signed-in page: relay status, pairing, certificate, version, timezone and the admin credentials. */
export default function RelayOverview({ initialReport, timezone, initialTimeFormat, username }: Props) {
  const { report, refreshing, refreshPublicIp, replacing, replaceCertificate, pairingBusy, newCode, createPairingCode, cancelPairingCode, revokeInstance } =
    useRelayStatus(initialReport);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [repairTarget, setRepairTarget] = useState<PairedInstanceSummary | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<PairedInstanceSummary | null>(null);
  const pairingCardRef = useRef<HTMLElement>(null);
  const { timeFormat, saving, saveTimeFormat } = useTimeFormat(initialTimeFormat);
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
  }, [report.pairing.instances, showToast]);

  // Leave re-pair mode if the instance is revoked meanwhile, or by another session
  useEffect(() => {
    if (repairTarget && !report.pairing.instances.some((instance) => instance.id === repairTarget.id)) setRepairTarget(null);
  }, [report.pairing.instances, repairTarget]);

  const handleCreateCode = async (instanceName: string, address: string) => {
    const repairing = repairTarget;
    const result = await createPairingCode(instanceName, address, repairing?.id);
    if (result.ok) setRepairTarget(null);
    const created = repairing ? 'Re-pair code created. Paste it into OpenFareScraper.' : 'Pairing code created. Paste it into OpenFareScraper.';
    showToast(result.ok ? created : (result.error ?? 'The pairing code was not created.'), result.ok ? 'success' : 'error');
  };

  const handleRepair = (instance: PairedInstanceSummary) => {
    setRepairTarget(instance);
    pairingCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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

  const handleRefresh = async () => {
    const result = await refreshPublicIp();
    const { message, type } = result.ok ? refreshToast(result) : { message: result.error ?? 'The refresh failed.', type: 'error' as const };
    showToast(message, type);
  };

  const handleReplaceCertificate = async () => {
    const result = await replaceCertificate();
    setConfirmReplace(false);
    showToast(result.ok ? 'Certificate replaced. Paired instances must pair again.' : (result.error ?? 'The certificate was not replaced.'), result.ok ? 'success' : 'error');
  };

  const handleTimeFormatChange = async (next: TimeFormat) => {
    if (saving || next === timeFormat) return;
    const result = await saveTimeFormat(next);
    showToast(result.ok ? `Times now show in ${next === '24h' ? '24-hour' : '12-hour'} format.` : (result.error ?? 'The time format was not saved.'), result.ok ? 'success' : 'error');
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-100">Dashboard</h1>

      <RelayStatusCard report={report} timezone={timezone} timeFormat={timeFormat} refreshing={refreshing} onRefresh={() => void handleRefresh()} />
      <PairedInstancesCard
        pairing={report.pairing}
        timezone={timezone}
        timeFormat={timeFormat}
        busy={pairingBusy}
        onRepair={handleRepair}
        onRevoke={setRevokeTarget}
      />
      <PairingCard
        ref={pairingCardRef}
        pairing={report.pairing}
        newCode={newCode}
        busy={pairingBusy}
        relayRunning={report.relay.status === 'running'}
        timezone={timezone}
        timeFormat={timeFormat}
        repairTarget={repairTarget}
        onCreate={(instanceName, address) => void handleCreateCode(instanceName, address)}
        onCancel={() => void handleCancelCode()}
        onCancelRepair={() => setRepairTarget(null)}
        onCopied={showToast}
      />
      <RelayCertificateCard
        certificate={report.certificate}
        timezone={timezone}
        timeFormat={timeFormat}
        replacing={replacing}
        onReplace={() => setConfirmReplace(true)}
        onCopied={showToast}
      />
      <AppVersionCard version={report.version} />
      <TimezoneCard timezone={timezone} timeFormat={timeFormat} saving={saving} onTimeFormatChange={(next) => void handleTimeFormatChange(next)} />
      <CredentialsCard username={username} onSaved={(message) => showToast(message, 'success')} onError={(message) => showToast(message, 'error')} />

      <ReplaceCertificateModal
        isOpen={confirmReplace}
        replacing={replacing}
        onConfirm={() => void handleReplaceCertificate()}
        onCancel={() => setConfirmReplace(false)}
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
