import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { VerifyEmailClient } from '@/components/VerifyEmailClient';
import { isSuperAdminEmail } from '@/lib/utils/gym';

async function VerifyGateLoader() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user?.email_confirmed_at) {
    if (isSuperAdminEmail(user.email)) {
      redirect('/super-admin');
    }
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
