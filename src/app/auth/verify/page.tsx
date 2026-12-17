import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getSuperAdminSessionFromCookies } from '@/lib/auth/superAdminSession';
import { VerifyEmailClient } from '@/components/VerifyEmailClient';
import { isSuperAdminEmail } from '@/lib/utils/gym';

async function VerifyGateLoader() {
  await connection();
  const adminSession = await getSuperAdminSessionFromCookies();
  if (adminSession) {
    redirect('/super-admin');
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user && isSuperAdminEmail(user.email)) {
    redirect('/super-admin');
  }
  if (user?.email_confirmed_at) {
    redirect('/dashboard');
  }

  return <VerifyEmailClient initialEmail={user?.email ?? ''} />;
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#A1A1AA',
          }}
        >
          Checking verification status...
        </div>
      }
    >
      <VerifyGateLoader />
    </Suspense>
  );
}
