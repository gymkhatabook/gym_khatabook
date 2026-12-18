import { NextResponse } from 'next/server';
import { createAdminClient, createServerSupabaseClient } from '@/lib/supabase/server';
import { issueAndSendOtp } from '@/lib/auth/otp';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      email?: string;
      password?: string;
    };

    const email = (body.email?.trim() ?? '').toLowerCase();
    const password = body.password ?? '';

    if (!email || !password) {
      return NextResponse.json(
        { error: 'Please enter both Email ID and Password.' },
        { status: 400 }
      );
    }

    const supabase = await createServerSupabaseClient();
    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError) {
      const msgLower = signInError.message.toLowerCase();
      if (msgLower.includes('email not confirmed')) {
        const admin = createAdminClient();
        const { data: gymRow } = await admin
          .from('gyms')
          .select('gym_name')
          .ilike('email', email)
          .maybeSingle();

        await issueAndSendOtp({
          admin,
          email,
          purpose: 'signup_verification',
          gymName: gymRow?.gym_name,
        }).catch(() => null);

        return NextResponse.json({
          success: true,
          redirectTo: `/auth/verify?email=${encodeURIComponent(email)}`,
        });
      }

      return NextResponse.json({ error: signInError.message }, { status: 401 });
    }

    const user = data.user;
    if (!user) {
      return NextResponse.json(
        { error: 'Unable to sign in. Please try again.' },
        { status: 401 }
      );
    }

    const redirectTo = !user.email_confirmed_at
      ? `/auth/verify?email=${encodeURIComponent(user.email ?? email)}`
      : '/dashboard';

    return NextResponse.json({
      success: true,
      redirectTo,
    });
  } catch (error) {
    console.error('Login API error:', error);
    return NextResponse.json(
      { error: 'Login failed. Please try again.' },
      { status: 500 }
    );
  }
}
