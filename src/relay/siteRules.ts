import { DEFAULT_SITE_ACCESS, type SiteAccess } from '@/config/siteAccess';
import { getSiteAccess } from '@/db/adminSettings';
import { addBlockedDomains, MAX_BLOCKED_HOSTS_PER_DAY } from '@/db/blockedDomains';
import type { Db } from '@/db/index';
import { isFlightSite } from './destinations/allowedSites';
import { connectDestination, type ConnectOptions } from './destinations/connectDestination';
import type { OpenDestination } from './tunnel';

/**
 * Applies the host's Allowed Sites setting to each CONNECT, reading it from the database each time so a change
 * applies to the next connection. Blocked hostnames are counted in memory until flush() writes them.
 */
export class SiteRules {
  private blocked = new Map<string, number>();
  /** True once any public site has been allowed, until the tunnels opened then have been closed. */
  private anySiteSeen = false;

  constructor(
    private readonly db: Db,
    private readonly options: Omit<ConnectOptions, 'isSiteAllowed'> = {},
    private readonly now: () => number = Date.now
  ) {}

  readonly open: OpenDestination = async (authority) => {
    const access = this.readAccess();
    const outcome = await connectDestination(authority, {
      ...this.options,
      isSiteAllowed: access === 'any_public' ? () => true : isFlightSite,
    });
    if (!outcome.ok && outcome.reason === 'site not allowed' && outcome.host) this.countBlocked(outcome.host);
    return outcome;
  };

  /** True once after the setting goes back to flight sites only, when the open tunnels must be closed. */
  mustCloseTunnels(): boolean {
    if (this.readAccess() === 'any_public' || !this.anySiteSeen) return false;
    this.anySiteSeen = false;
    return true;
  }

  /** Writes the blocked hostnames counted since the last call. Keeps them for the next call if writing fails. */
  flush(): void {
    if (this.blocked.size === 0) return;
    addBlockedDomains(this.db, this.blocked, this.now());
    this.blocked = new Map();
  }

  private countBlocked(host: string): void {
    const count = this.blocked.get(host);
    if (count === undefined && this.blocked.size >= MAX_BLOCKED_HOSTS_PER_DAY) return;
    this.blocked.set(host, (count ?? 0) + 1);
  }

  /** The setting, or flight sites only when it cannot be read. */
  private readAccess(): SiteAccess {
    let access = DEFAULT_SITE_ACCESS;
    try {
      access = getSiteAccess(this.db);
    } catch (error) {
      console.error('[Relay] Could not read the allowed sites setting:', error);
    }
    if (access === 'any_public') this.anySiteSeen = true;
    return access;
  }
}
