import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { VerifyEmailClient } from '@/components/VerifyEmailClient';

async function VerifyGateLoader() {
  await connection();

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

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
