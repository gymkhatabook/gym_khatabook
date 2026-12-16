import { NextResponse } from 'next/server';
import { createAdminClient, createServerSupabaseClient } from '@/lib/supabase/server';
import { findAuthUserByEmail, verifyOtpHash } from '@/lib/auth/otp';
import type { OtpEmailPurpose } from '@/lib/email/brevo';
import { isSuperAdminEmail } from '@/lib/utils/gym';

const ALLOWED_PURPOSES: OtpEmailPurpose[] = ['signup_verification', 'password_reset'];

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      email?: string;
      otp?: string;
      purpose?: OtpEmailPurpose;
      new_password?: string;
    };

    const email = (body.email?.trim() ?? '').toLowerCase();
    const otp = (body.otp?.trim() ?? '').replace(/\D/g, '');
    const purpose = body.purpose;
    const newPassword = body.new_password ?? '';

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Please enter a valid Email ID.' }, { status: 400 });
    }
    if (!purpose || !ALLOWED_PURPOSES.includes(purpose)) {
      return NextResponse.json({ error: 'Invalid verification purpose.' }, { status: 400 });
    }
    if (!/^\d{6}$/.test(otp)) {
      return NextResponse.json(
        { error: 'Please enter a valid 6-digit OTP code.' },
        { status: 400 }
      );
    }
    if (purpose === 'password_reset' && newPassword.length < 6) {
      return NextResponse.json(
        { error: 'New password must be at least 6 characters long.' },
        { status: 400 }
      );
    }

    const admin = createAdminClient();

    const { data: otpRow, error: fetchError } = await admin
      .from('email_otps')
      .select('*')
      .eq('email', email)
      .eq('purpose', purpose)
      .is('used_at', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (fetchError) {
      return NextResponse.json(
        { error: 'Unable to validate OTP right now. Please try again.' },
        { status: 500 }
      );
    }

    if (!otpRow) {
      return NextResponse.json(
        { error: 'No active OTP found. Please click Resend OTP to get a new 6-digit code.' },
        { status: 400 }
      );
    }

    const now = new Date();
    if (new Date(otpRow.expires_at).getTime() <= now.getTime()) {
      await admin
        .from('email_otps')
        .update({ used_at: now.toISOString() })
        .eq('id', otpRow.id);

      return NextResponse.json(
        { error: 'This OTP has expired. Please request a new 6-digit code.' },
        { status: 400 }
      );
    }

    if (otpRow.attempts >= otpRow.max_attempts) {
      await admin
        .from('email_otps')
        .update({ used_at: now.toISOString() })
        .eq('id', otpRow.id);

      return NextResponse.json(
        { error: 'Too many incorrect attempts. Please request a new 6-digit OTP.' },
        { status: 429 }
      );
    }

    const isMatch = verifyOtpHash(email, purpose, otp, otpRow.otp_hash);
    if (!isMatch) {
      const nextAttempts = otpRow.attempts + 1;
      const exhausted = nextAttempts >= otpRow.max_attempts;
      await admin
        .from('email_otps')
        .update({
          attempts: nextAttempts,
          ...(exhausted ? { used_at: now.toISOString() } : {}),
        })
        .eq('id', otpRow.id);

      const remaining = Math.max(0, otpRow.max_attempts - nextAttempts);
      return NextResponse.json(
        {
          error: exhausted
            ? 'Too many incorrect attempts. Please request a new 6-digit OTP.'
            : `Incorrect OTP code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
        },
        { status: exhausted ? 429 : 400 }
      );
    }

    // Locate target Supabase Auth user
    const authUser = await findAuthUserByEmail(admin, email);
    if (!authUser) {
      return NextResponse.json(
        { error: 'Associated user account was not found.' },
        { status: 404 }
      );
    }

    // Consume OTP now that user lookup and payload validation succeeded
    await admin
      .from('email_otps')
      .update({ used_at: now.toISOString() })
      .eq('id', otpRow.id);

    if (purpose === 'signup_verification') {
      const { error: confirmError } = await admin.auth.admin.updateUserById(authUser.id, {
        email_confirm: true,
      });

      if (confirmError) {
        return NextResponse.json(
          { error: confirmError.message || 'Failed to confirm email address.' },
          { status: 500 }
        );
      }
    } else {
      const { error: updatePassError } = await admin.auth.admin.updateUserById(authUser.id, {
        password: newPassword,
        email_confirm: true,
      });

      if (updatePassError) {
        return NextResponse.json(
          { error: updatePassError.message || 'Failed to update password.' },
          { status: 500 }
        );
      }
    }

    // Establish an authenticated Supabase session immediately via server-side magiclink token verification
    let sessionEstablished = false;
    try {
      const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
        type: 'magiclink',
        email,
      });

      const hashedToken = linkData?.properties?.hashed_token;
      if (!linkError && hashedToken) {
        const supabase = await createServerSupabaseClient();
        const { error: sessionError } = await supabase.auth.verifyOtp({
          token_hash: hashedToken,
          type: 'magiclink',
        });
        sessionEstablished = !sessionError;
      }
    } catch {
      sessionEstablished = false;
    }

    return NextResponse.json({
      success: true,
      purpose,
      email,
      sessionEstablished,
      isSuperAdmin: isSuperAdminEmail(email),
    });
  } catch (error) {
    console.error('Verify OTP API error:', error);
    return NextResponse.json(
      { error: 'Unexpected error while verifying OTP.' },
      { status: 500 }
    );
  }
}
