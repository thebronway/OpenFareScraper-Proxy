'use client';

import { useState } from 'react';
import { Globe } from 'lucide-react';
import { FLIGHT_SITE_DOMAINS, FLIGHT_SITE_HOSTS, GOOGLE_COUNTRY_DOMAINS, KAYAK_COUNTRY_DOMAINS } from '@/config/flightSites';
import { SITE_ACCESS_MODES, type SiteAccess } from '@/config/siteAccess';
import SettingsCard from '../shared/SettingsCard';
import AllowAnySiteModal from './AllowAnySiteModal';

interface Props {
  siteAccess: SiteAccess;
  saving: boolean;
  onChange: (next: SiteAccess) => Promise<void>;
}

const MODE_LABELS: Record<SiteAccess, string> = { flight_sites: 'Google & KAYAK Only', any_public: 'Any Public Site' };

/** Which sites the relay may reach, and the list used for Google and KAYAK only. */
export default function AllowedSitesCard({ siteAccess, saving, onChange }: Props) {
  const [confirmAny, setConfirmAny] = useState(false);

  const handleSelect = (next: SiteAccess) => {
    if (next === siteAccess) return;
    if (next === 'any_public') setConfirmAny(true);
    else void onChange(next);
  };

  const handleConfirm = async () => {
    await onChange('any_public');
    setConfirmAny(false);
  };

  return (
    <SettingsCard className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Globe className="h-4 w-4 text-slate-300" />
          <h3 className="text-sm font-bold text-slate-100">Allowed Sites</h3>
        </div>
        <div
          role="group"
          aria-label="Allowed sites"
          className="inline-flex items-center p-0.5 rounded-lg bg-gunmetal-canvas border border-gunmetal-border self-start sm:self-center flex-shrink-0"
        >
          {SITE_ACCESS_MODES.map((mode) => {
            const active = siteAccess === mode;
            return (
              <button
                key={mode}
                type="button"
                disabled={saving}
                aria-pressed={active}
                onClick={() => handleSelect(mode)}
                className={`min-h-[44px] sm:min-h-[34px] px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                  active
                    ? 'bg-gunmetal-border border border-slate-500 text-slate-100 shadow-sm'
                    : 'border border-transparent text-gunmetal-muted hover:text-slate-100 hover:bg-gunmetal-canvas/70'
                }`}
              >
                {MODE_LABELS[mode]}
              </button>
            );
          })}
        </div>
      </div>

      {siteAccess === 'flight_sites' ? (
        <details className="p-3.5 rounded-lg bg-gunmetal-canvas border border-gunmetal-border text-xs text-slate-300">
          <summary className="cursor-pointer font-semibold">Show the allowed domains</summary>
          <div className="mt-3 space-y-3 font-mono break-words leading-relaxed">
            <p>{[...FLIGHT_SITE_DOMAINS, ...FLIGHT_SITE_HOSTS].join(', ')}</p>
            <p>{KAYAK_COUNTRY_DOMAINS.join(', ')}</p>
            <p>{GOOGLE_COUNTRY_DOMAINS.join(', ')}</p>
          </div>
        </details>
      ) : (
        <p className="bg-amber-950/40 border border-amber-800/60 rounded-lg p-3.5 text-xs text-amber-200 leading-relaxed">
          Paired instances can reach any public site over HTTPS through this connection.
        </p>
      )}

      <p className="text-xs text-gunmetal-muted leading-relaxed">
        By default the relay reaches only Google and KAYAK, including their country sites, the services their pages need, and api.ipify.org, which reports the
        public IP address. This device&apos;s local network is always blocked, whichever you choose.
      </p>

      <AllowAnySiteModal isOpen={confirmAny} saving={saving} onConfirm={() => void handleConfirm()} onCancel={() => setConfirmAny(false)} />
    </SettingsCard>
  );
}
