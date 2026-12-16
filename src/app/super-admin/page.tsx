import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { createAdminClient, createServerSupabaseClient } from '@/lib/supabase/server';
import { isSuperAdminEmail } from '@/lib/utils/gym';
import { SuperAdminClient } from '@/components/SuperAdminClient';
import type { SuperAdminGymRow } from '@/types/database';

async function SuperAdminContent() {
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
  if (!isSuperAdminEmail(user.email)) {
    redirect('/dashboard');
  }

  const admin = createAdminClient();

  // Select ONLY owner profile columns (never member details or revenue)
  const { data: gymsData } = await admin
    .from('gyms')
    .select(
      'id, gym_name, owner_name, whatsapp_number, full_address, email, subscription_status, plan_expiry_date, created_at'
    )
    .order('created_at', { ascending: false });

  // Fetch ONLY gym_id from members to compute total member count per gym
  const { data: memberRefs } = await admin.from('members').select('gym_id');

  const countsMap = new Map<string, number>();
  for (const row of memberRefs ?? []) {
    countsMap.set(row.gym_id, (countsMap.get(row.gym_id) ?? 0) + 1);
  }

  const gyms: SuperAdminGymRow[] = (gymsData ?? []).map((g) => ({
    ...g,
    total_member_count: countsMap.get(g.id) ?? 0,
  }));

  return <SuperAdminClient initialGyms={gyms} adminEmail={user.email ?? ''} />;
}

export default function SuperAdminPage() {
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
          Loading Super Admin console...
        </div>
      }
    >
      <SuperAdminContent />
    </Suspense>
  );
}
