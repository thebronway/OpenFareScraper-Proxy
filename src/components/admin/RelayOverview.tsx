import { Construction } from 'lucide-react';

/** The signed-in page. Status, pairing and activity cards arrive in later releases. */
export default function RelayOverview() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-100">Relay</h1>
        <p className="text-xs text-gunmetal-muted mt-1 leading-relaxed">
          Manage this OpenFareScraper-Proxy relay.
        </p>
      </div>

      <section className="bg-gunmetal-card border border-gunmetal-border rounded-xl p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3 mb-3">
          <h3 className="text-sm font-bold text-slate-100">Relay Status</h3>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold bg-amber-950/60 text-amber-300 border-amber-800/60">
            <Construction className="w-3 h-3" />
            Not relaying yet
          </span>
        </div>
        <p className="text-xs text-gunmetal-muted leading-relaxed">
          This version secures the admin page only. The relay refuses all traffic for now. Status,
          the public IP address, pairing with OpenFareScraper and recent activity arrive in later
          releases.
        </p>
      </section>
    </div>
  );
}
