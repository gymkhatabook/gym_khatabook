import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { SUPER_ADMIN_COOKIE_NAME } from '@/lib/auth/superAdminSession';

export async function POST() {
  try {
    const supabase = await createServerSupabaseClient();
    await supabase.auth.signOut().catch(() => null);
  } catch {
    // Ignore Supabase signOut error when clearing Super Admin session only
  }

  const response = NextResponse.json({ success: true });
  response.cookies.set(SUPER_ADMIN_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
    secure: process.env.NODE_ENV === 'production',
  });
  return response;
}
