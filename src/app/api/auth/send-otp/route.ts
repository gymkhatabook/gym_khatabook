import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { findAuthUserByEmail, issueAndSendOtp } from '@/lib/auth/otp';
import type { OtpEmailPurpose } from '@/lib/email/brevo';

const ALLOWED_PURPOSES: OtpEmailPurpose[] = ['signup_verification', 'password_reset'];

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      email?: string;
      purpose?: OtpEmailPurpose;
    };

    const email = (body.email?.trim() ?? '').toLowerCase();
    const purpose = body.purpose;

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Please enter a valid Email ID.' }, { status: 400 });
    }

    if (!purpose || !ALLOWED_PURPOSES.includes(purpose)) {
      return NextResponse.json({ error: 'Invalid OTP purpose.' }, { status: 400 });
    }

    const admin = createAdminClient();

    const { data: gymRow } = await admin
      .from('gyms')
      .select('id, gym_name, email')
      .ilike('email', email)
      .maybeSingle();

    const authUser = await findAuthUserByEmail(admin, email);

    if (!authUser) {
      return NextResponse.json(
        { error: 'No account found for this Email ID. Please register first.' },
        { status: 404 }
      );
    }

    if (purpose === 'signup_verification' && authUser.emailConfirmedAt) {
      return NextResponse.json(
        { error: 'This Email ID is already verified. Please sign in.' },
        { status: 400 }
      );
    }

    const result = await issueAndSendOtp({
      admin,
      email,
      purpose,
      gymName: gymRow?.gym_name,
    });

    if (!result.ok) {
      return NextResponse.json(
        {
          error: result.error,
          retryAfterSeconds: result.retryAfterSeconds,
        },
        { status: result.status }
      );
    }

    return NextResponse.json({
      success: true,
      email,
      purpose,
      expiresAt: result.expiresAt,
      cooldownSeconds: result.cooldownSeconds,
    });
  } catch (error) {
    console.error('Send OTP API error:', error);
    return NextResponse.json(
      { error: 'Unexpected error while sending verification OTP.' },
      { status: 500 }
    );
  }
}
