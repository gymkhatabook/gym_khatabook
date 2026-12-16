import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { isGymSubscriptionLocked, isSuperAdminEmail } from '@/lib/utils/gym';
import { SubscriptionExpiredClient } from '@/components/SubscriptionExpiredClient';

async function SubscriptionExpiredContent() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/auth');
  }
  if (!user.email_confirmed_at) {
    redirect(`/auth/verify?email=${encodeURIComponent(user.email ?? '')}`);
  }
  if (isSuperAdminEmail(user.email)) {
    redirect('/super-admin');
  }

  const { data: gym } = await supabase
    .from('gyms')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (!gym) {
    redirect('/auth');
  }

  if (!isGymSubscriptionLocked(gym)) {
    redirect('/dashboard');
  }

  return <SubscriptionExpiredClient gym={gym} />;
}

export default function SubscriptionExpiredPage() {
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
          Checking subscription status...
        </div>
      }
    >
      <SubscriptionExpiredContent />
    </Suspense>
  );
}
