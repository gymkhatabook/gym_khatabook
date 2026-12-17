import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getSuperAdminSessionFromCookies } from '@/lib/auth/superAdminSession';
import { isGymSubscriptionLocked, isSuperAdminEmail } from '@/lib/utils/gym';
import { SubscriptionExpiredClient } from '@/components/SubscriptionExpiredClient';
import { AuthCardSkeleton } from '@/components/SkeletonLoader';
import { GYM_SELECT_COLUMNS } from '@/types/database';

async function SubscriptionExpiredContent() {
  await connection();
  const adminSession = await getSuperAdminSessionFromCookies();
  if (adminSession) {
    redirect('/super-admin');
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/auth?tab=login');
  }
  if (isSuperAdminEmail(user.email)) {
    redirect('/super-admin');
  }
  if (!user.email_confirmed_at) {
    redirect(`/auth/verify?email=${encodeURIComponent(user.email ?? '')}`);
  }

  const { data: gym } = await supabase
    .from('gyms')
    .select(GYM_SELECT_COLUMNS)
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
    <Suspense fallback={<AuthCardSkeleton />}>
      <SubscriptionExpiredContent />
    </Suspense>
  );
}
