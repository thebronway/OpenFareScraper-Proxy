'use client';

import { useState } from 'react';
import type { SiteAccess } from '@/config/siteAccess';
import type { TimeFormat } from '@/config/timeFormat';
import type { SaveResult } from '@/hooks/useTimeFormat';
import type { StatusReport } from '@/services/status/statusReport';
import AllowedSitesCard from './security/AllowedSitesCard';
import CredentialsCard from './security/CredentialsCard';
import RelayCertificateCard from './security/RelayCertificateCard';
import ReplaceCertificateModal from './security/ReplaceCertificateModal';
import SettingsIntroBanner from './shared/SettingsIntroBanner';

interface Props {
  certificate: StatusReport['certificate'];
  replacing: boolean;
  onReplaceCertificate: () => Promise<SaveResult>;
  siteAccess: SiteAccess;
  savingSiteAccess: boolean;
  onSaveSiteAccess: (next: SiteAccess) => Promise<SaveResult>;
  username: string;
  timezone: string;
  timeFormat: TimeFormat;
  onNotify: (message: string, type: 'success' | 'error') => void;
}

/** Allowed Sites, Relay Certificate and the admin credentials. */
export default function SecurityTab({
  certificate,
  replacing,
  onReplaceCertificate,
  siteAccess,
  savingSiteAccess,
  onSaveSiteAccess,
  username,
  timezone,
  timeFormat,
  onNotify,
}: Props) {
  const [confirmReplace, setConfirmReplace] = useState(false);

  const handleReplaceCertificate = async () => {
    const result = await onReplaceCertificate();
    setConfirmReplace(false);
    onNotify(result.ok ? 'Certificate replaced. Paired instances must pair again.' : (result.error ?? 'The certificate was not replaced.'), result.ok ? 'success' : 'error');
  };

  const handleSiteAccessChange = async (next: SiteAccess) => {
    const result = await onSaveSiteAccess(next);
    const saved = next === 'any_public' ? 'The relay can now reach any public site.' : 'The relay now reaches Google and KAYAK only.';
    onNotify(result.ok ? saved : (result.error ?? 'The allowed sites were not saved.'), result.ok ? 'success' : 'error');
  };

  return (
    <div className="space-y-6 pt-2">
      <SettingsIntroBanner
        title="Relay Access"
        description="Which sites the relay may reach, the relay port's certificate, and the username and password for this admin page. Replacing the certificate means every paired instance must pair again."
      />
      <AllowedSitesCard siteAccess={siteAccess} saving={savingSiteAccess} onChange={handleSiteAccessChange} />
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
