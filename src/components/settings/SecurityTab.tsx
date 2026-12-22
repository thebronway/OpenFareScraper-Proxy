'use client';

import { useState } from 'react';
import type { TimeFormat } from '@/config/timeFormat';
import type { SaveResult } from '@/hooks/useTimeFormat';
import type { StatusReport } from '@/services/status/statusReport';
import CredentialsCard from './security/CredentialsCard';
import RelayCertificateCard from './security/RelayCertificateCard';
import ReplaceCertificateModal from './security/ReplaceCertificateModal';
import SettingsIntroBanner from './shared/SettingsIntroBanner';

interface Props {
  certificate: StatusReport['certificate'];
  replacing: boolean;
  onReplaceCertificate: () => Promise<SaveResult>;
  username: string;
  timezone: string;
  timeFormat: TimeFormat;
  onNotify: (message: string, type: 'success' | 'error') => void;
}

/** Relay Certificate and the admin credentials. */
export default function SecurityTab({ certificate, replacing, onReplaceCertificate, username, timezone, timeFormat, onNotify }: Props) {
  const [confirmReplace, setConfirmReplace] = useState(false);

  const handleReplaceCertificate = async () => {
    const result = await onReplaceCertificate();
    setConfirmReplace(false);
    onNotify(result.ok ? 'Certificate replaced. Paired instances must pair again.' : (result.error ?? 'The certificate was not replaced.'), result.ok ? 'success' : 'error');
  };

  return (
    <div className="space-y-6 pt-2">
      <SettingsIntroBanner
        title="Relay Access"
        description="The relay port's certificate, and the username and password for this admin page. Replacing the certificate means every paired instance must pair again."
      />
      <RelayCertificateCard
        certificate={certificate}
        timezone={timezone}
        timeFormat={timeFormat}
        replacing={replacing}
        onReplace={() => setConfirmReplace(true)}
        onCopied={onNotify}
      />
      <CredentialsCard username={username} onSaved={(message) => onNotify(message, 'success')} onError={(message) => onNotify(message, 'error')} />

      <ReplaceCertificateModal
        isOpen={confirmReplace}
        replacing={replacing}
        onConfirm={() => void handleReplaceCertificate()}
        onCancel={() => setConfirmReplace(false)}
      />
    </div>
  );
}
