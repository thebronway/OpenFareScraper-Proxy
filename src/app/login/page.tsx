import { redirect } from 'next/navigation';
import AuthCard from '@/components/auth/AuthCard';
import Footer from '@/components/shell/Footer';
import { getPageAuthState } from '@/services/auth/serverSession';
import { sanitizeRedirectPath } from '@/utils/redirect';

export const dynamic = 'force-dynamic';

interface Props {
  searchParams: Promise<{ next?: string | string[] }>;
}

/** Password setup on first start, otherwise sign-in. Afterwards goes to the page in `next`. */
export default async function LoginPage({ searchParams }: Props) {
  const { next } = await searchParams;
  const nextPath = sanitizeRedirectPath(Array.isArray(next) ? next[0] : next);
  const auth = await getPageAuthState();

  if (auth.session) redirect(nextPath);

  return (
    <>
      <main className="flex-grow w-full">
        <AuthCard mode={auth.hasPassword ? 'login' : 'setup'} defaultUsername={auth.defaultUsername} nextPath={nextPath} />
      </main>
      <Footer />
    </>
  );
}
