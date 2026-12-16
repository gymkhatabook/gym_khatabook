import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { isSuperAdminEmail } from '@/lib/utils/gym';

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return NextResponse.json({ authenticated: false }, { status: 401 });
    }

    return NextResponse.json({
      authenticated: true,
      email: user.email,
      emailVerified: Boolean(user.email_confirmed_at),
      isSuperAdmin: isSuperAdminEmail(user.email),
    });
  } catch {
    return NextResponse.json({ authenticated: false }, { status: 500 });
  }
}
