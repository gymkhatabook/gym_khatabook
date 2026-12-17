import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { endOfMonth, format, startOfMonth } from 'date-fns';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getSuperAdminSessionFromCookies } from '@/lib/auth/superAdminSession';
import { isGymSubscriptionLocked, isSuperAdminEmail } from '@/lib/utils/gym';
import { DashboardClient } from '@/components/DashboardClient';
import { DashboardSkeleton } from '@/components/SkeletonLoader';
import {
  GYM_SELECT_COLUMNS,
  MEMBER_SELECT_COLUMNS,
  PAYMENT_SUMMARY_COLUMNS,
  type Gym,
  type Member,
  type MemberPayment,
} from '@/types/database';

async function DashboardContent() {
  // Opt into per-request dynamic rendering before accessing cookies or Date.now()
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

  const now = new Date();
  const nowMs = now.getTime();
  const todayIso = format(now, 'yyyy-MM-dd');
  const monthStartIso = startOfMonth(now).toISOString();
  const monthEndIso = endOfMonth(now).toISOString();

  // Fetch gym profile, members, and current calendar-month payments in parallel (1 round-trip)
  const [gymRes, membersRes, paymentsRes] = await Promise.all([
    supabase
      .from('gyms')
      .select(GYM_SELECT_COLUMNS)
      .eq('id', user.id)
      .maybeSingle(),
    supabase
      .from('members')
      .select(MEMBER_SELECT_COLUMNS)
      .eq('gym_id', user.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('member_payments')
      .select(PAYMENT_SUMMARY_COLUMNS)
      .eq('gym_id', user.id)
      .gte('paid_at', monthStartIso)
      .lte('paid_at', monthEndIso)
      .order('paid_at', { ascending: false }),
  ]);

  const gym = gymRes.data as Gym | null;
  if (!gym) {
    redirect('/auth?tab=login');
  }

  // Enforce 30-day lockout
  if (isGymSubscriptionLocked(gym, nowMs)) {
    redirect('/subscription-expired');
  }

  return (
    <DashboardClient
      initialGym={gym}
      initialMembers={(membersRes.data ?? []) as Member[]}
      initialMonthlyPayments={
        (paymentsRes.data ?? []) as Pick<MemberPayment, 'id' | 'amount' | 'paid_at'>[]
      }
      initialNowMs={nowMs}
      initialTodayIso={todayIso}
    />
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}
