import { Suspense } from 'react';
import { connection } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { getSuperAdminSessionFromCookies } from '@/lib/auth/superAdminSession';
import { SuperAdminClient } from '@/components/SuperAdminClient';
import { SuperAdminLoginCard } from '@/components/SuperAdminLoginCard';
import { DashboardSkeleton } from '@/components/SkeletonLoader';
import type { SuperAdminGymRow } from '@/types/database';

async function SuperAdminContent() {
  await connection();
  const nowMs = new Date().getTime();
  const adminSession = await getSuperAdminSessionFromCookies();

  if (!adminSession) {
    return <SuperAdminLoginCard />;
  }

  const admin = createAdminClient();

  // Fetch gyms and member gym_id refs in parallel (privacy-safe: count only)
  const [{ data: gymsData }, { data: memberRefs }] = await Promise.all([
    admin
      .from('gyms')
      .select(
        'id, gym_name, owner_name, whatsapp_number, full_address, email, subscription_status, plan_expiry_date, created_at'
      )
      .order('created_at', { ascending: false }),
    admin.from('members').select('gym_id'),
  ]);

  const countsMap = new Map<string, number>();
  for (const row of memberRefs ?? []) {
    countsMap.set(row.gym_id, (countsMap.get(row.gym_id) ?? 0) + 1);
  }

  const gyms: SuperAdminGymRow[] = (gymsData ?? []).map((g) => ({
    ...g,
    total_member_count: countsMap.get(g.id) ?? 0,
  }));

  return (
    <SuperAdminClient
      initialGyms={gyms}
      adminId={adminSession.adminId}
      initialNowMs={nowMs}
    />
  );
}

export default function SuperAdminPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <SuperAdminContent />
    </Suspense>
  );
}
