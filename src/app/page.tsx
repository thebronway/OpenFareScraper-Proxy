import { redirect } from 'next/navigation';
import { getPageAuthState } from '@/services/auth/serverSession';

export const dynamic = 'force-dynamic';

/** Goes to the dashboard when signed in, otherwise to the sign-in page. */
export default async function HomePage() {
  const { session } = await getPageAuthState();
  redirect(session ? '/dashboard' : '/login');
}
