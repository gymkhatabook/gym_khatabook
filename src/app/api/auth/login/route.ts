import { NextResponse } from 'next/server';
import { createAdminClient, createServerSupabaseClient } from '@/lib/supabase/server';
import { issueAndSendOtp } from '@/lib/auth/otp';
import {
  SUPER_ADMIN_COOKIE_NAME,
  SUPER_ADMIN_SESSION_TTL_SECONDS,
  createSuperAdminSessionToken,
  verifySuperAdminPassword,
} from '@/lib/auth/superAdminSession';
import { isSuperAdminEmail } from '@/lib/utils/gym';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      email?: string;
      password?: string;
    };

    const rawIdentifier = (body.email?.trim() ?? '').toLowerCase();
    const password = body.password ?? '';

    if (!rawIdentifier || !password) {
      return NextResponse.json(
        { error: 'Please enter both Email ID and Password.' },
        { status: 400 }
      );
    }

    // Direct Super Admin authentication (reads SUPER_ADMIN_EMAIL & SUPER_ADMIN_PASSWORD from server env)
    if (isSuperAdminEmail(rawIdentifier)) {
      const passwordValid = await verifySuperAdminPassword(password);
      if (!passwordValid) {
        return NextResponse.json(
          { error: 'Invalid Super Admin credentials.' },
          { status: 401 }
        );
      }

      const token = await createSuperAdminSessionToken(rawIdentifier);
      const response = NextResponse.json({
        success: true,
        redirectTo: '/super-admin',
      });

      response.cookies.set(SUPER_ADMIN_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: SUPER_ADMIN_SESSION_TTL_SECONDS,
        secure: process.env.NODE_ENV === 'production',
      });

      return response;
    }

    // Standard Gym Owner authentication via Supabase Auth
    const supabase = await createServerSupabaseClient();
    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email: rawIdentifier,
      password,
    });

    if (signInError) {
      const msgLower = signInError.message.toLowerCase();
      if (msgLower.includes('email not confirmed')) {
        const admin = createAdminClient();
        const { data: gymRow } = await admin
          .from('gyms')
          .select('gym_name')
          .ilike('email', rawIdentifier)
          .maybeSingle();

        await issueAndSendOtp({
          admin,
          email: rawIdentifier,
          purpose: 'signup_verification',
          gymName: gymRow?.gym_name,
        }).catch(() => null);

        return NextResponse.json({
          success: true,
          redirectTo: `/auth/verify?email=${encodeURIComponent(rawIdentifier)}`,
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
      ? `/auth/verify?email=${encodeURIComponent(user.email ?? rawIdentifier)}`
      : '/dashboard';

    const response = NextResponse.json({
      success: true,
      redirectTo,
    });
    // Ensure any previous Super Admin cookie is cleared when signing in as a gym owner
    response.cookies.set(SUPER_ADMIN_COOKIE_NAME, '', {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    });

    return response;
  } catch (error) {
    console.error('Login API error:', error);
    return NextResponse.json(
      { error: 'Login failed. Please try again.' },
      { status: 500 }
    );
  }
}
