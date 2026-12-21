import RelayOverview from '@/components/admin/RelayOverview';
import AuthCard from '@/components/auth/AuthCard';
import Footer from '@/components/shell/Footer';
import Navbar from '@/components/shell/Navbar';
import { getPageAuthState } from '@/services/auth/serverSession';

export const dynamic = 'force-dynamic';

/** The only page: password setup, sign-in, or the admin view, depending on the sign-in state. */
export default async function HomePage() {
  const auth = await getPageAuthState();

  if (!auth.session) {
    return (
      <>
        <main className="flex-grow w-full">
          <AuthCard mode={auth.hasPassword ? 'login' : 'setup'} defaultUsername={auth.defaultUsername} />
        </main>
        <Footer />
      </>
    );
  }

  return (
    <>
      <Navbar />
      <main className="flex-grow w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <RelayOverview />
      </main>
      <Footer />
    </>
  );
}
