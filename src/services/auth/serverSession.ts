import { cookies } from 'next/headers';
import { getDb } from '@/db/index';
import { getAuthConfig } from '@/db/authConfig';
import { getSessionFromToken, SESSION_COOKIE_NAME, type CurrentSession } from './sessions';

export interface PageAuthState {
  hasPassword: boolean;
  defaultUsername: string;
  session: CurrentSession | null;
}

/** Reads the sign-in state for a server-rendered page. */
export async function getPageAuthState(): Promise<PageAuthState> {
  const db = getDb();
  const config = getAuthConfig(db);
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  return {
    hasPassword: Boolean(config.passwordHash),
    defaultUsername: config.username,
    session: getSessionFromToken(db, token, Date.now()),
  };
}
