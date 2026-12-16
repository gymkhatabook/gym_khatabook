import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { endOfMonth, startOfMonth } from 'date-fns';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { isGymSubscriptionLocked, isSuperAdminEmail } from '@/lib/utils/gym';
import { DashboardClient } from '@/components/DashboardClient';
import type { Member, MemberPayment } from '@/types/database';

async function DashboardContent() {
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

  // Enforce 30-day lockout
  if (isGymSubscriptionLocked(gym)) {
    redirect('/subscription-expired');
  }

  const { data: membersData } = await supabase
    .from('members')
    .select('*')
    .eq('gym_id', gym.id)
    .order('created_at', { ascending: false });

  const now = new Date();
  const monthStartIso = startOfMonth(now).toISOString();
  const monthEndIso = endOfMonth(now).toISOString();

  const { data: paymentsData } = await supabase
    .from('member_payments')
    .select('*')
    .eq('gym_id', gym.id)
    .gte('paid_at', monthStartIso)
    .lte('paid_at', monthEndIso)
    .order('paid_at', { ascending: false });

  return (
    <DashboardClient
      initialGym={gym}
      initialMembers={(membersData ?? []) as Member[]}
      initialMonthlyPayments={(paymentsData ?? []) as MemberPayment[]}
    />
  );
}

export default function DashboardPage() {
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
          Loading your Gym KhataBook dashboard...
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
