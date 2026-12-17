import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { findAuthUserByEmail, issueAndSendOtp } from '@/lib/auth/otp';
import { isSuperAdminEmail, isValidIndianPhone, normalizeIndianPhone } from '@/lib/utils/gym';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      gym_name?: string;
      owner_name?: string;
      whatsapp_number?: string;
      full_address?: string;
      email?: string;
      password?: string;
    };

    const gymName = body.gym_name?.trim() ?? '';
    const ownerName = body.owner_name?.trim() ?? '';
    const whatsappDigits = normalizeIndianPhone(body.whatsapp_number ?? '');
    const fullAddress = body.full_address?.trim() ?? '';
    const email = (body.email?.trim() ?? '').toLowerCase();
    const password = body.password ?? '';

    if (!gymName || gymName.length < 2) {
      return NextResponse.json({ error: 'Please enter a valid Gym Name.' }, { status: 400 });
    }
    if (!ownerName || ownerName.length < 2) {
      return NextResponse.json({ error: 'Please enter a valid Owner Name.' }, { status: 400 });
    }
    if (!isValidIndianPhone(whatsappDigits)) {
      return NextResponse.json(
        { error: 'Please enter a valid 10-digit Indian WhatsApp number.' },
        { status: 400 }
      );
    }
    if (!fullAddress || fullAddress.length < 6) {
      return NextResponse.json(
        { error: 'Please enter your Full Address including Pincode.' },
        { status: 400 }
      );
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Please enter a valid Email ID.' }, { status: 400 });
    }
    if (isSuperAdminEmail(email)) {
      return NextResponse.json(
        { error: 'This Email ID is reserved and cannot be used for gym registration.' },
        { status: 403 }
      );
    }
    if (password.length < 6) {
      return NextResponse.json(
        { error: 'Password must be at least 6 characters long.' },
        { status: 400 }
      );
    }

    const admin = createAdminClient();

    // Server-side duplicate check on gyms table before creating auth user
    const { data: existingEmailGym, error: emailLookupError } = await admin
      .from('gyms')
      .select('id, email')
      .ilike('email', email)
      .maybeSingle();

    if (emailLookupError) {
      return NextResponse.json(
        { error: 'Unable to validate account uniqueness. Please try again.' },
        { status: 500 }
      );
    }

    if (existingEmailGym) {
      return NextResponse.json(
        {
          error:
            'An account with this Email ID already exists. Please sign in or use Forgot Password to recover access.',
        },
        { status: 409 }
      );
    }

    const { data: existingPhoneGym, error: phoneLookupError } = await admin
      .from('gyms')
      .select('id, whatsapp_number')
      .eq('whatsapp_number', whatsappDigits)
      .maybeSingle();

    if (phoneLookupError) {
      return NextResponse.json(
        { error: 'Unable to validate WhatsApp number uniqueness. Please try again.' },
        { status: 500 }
      );
    }

    if (existingPhoneGym) {
      return NextResponse.json(
        {
          error:
            'This Owner WhatsApp Number is already registered with an existing gym. Please sign in or recover your Email ID.',
        },
        { status: 409 }
      );
    }

    // Clean up any orphaned unconfirmed auth user (without a gyms row) so registration never gets stuck
    const existingAuthUser = await findAuthUserByEmail(admin, email);
    if (existingAuthUser) {
      if (!existingAuthUser.emailConfirmedAt) {
        await admin.auth.admin.deleteUser(existingAuthUser.id).catch(() => null);
      } else {
        return NextResponse.json(
          {
            error:
              'An account with this Email ID already exists. Please sign in or reset your password.',
          },
          { status: 409 }
        );
      }
    }

    // Create auth user unconfirmed; verification happens via Brevo 6-digit OTP
    const { data: createdUser, error: createUserError } =
      await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: false,
        user_metadata: {
          gym_name: gymName,
          owner_name: ownerName,
          whatsapp_number: whatsappDigits,
          full_address: fullAddress,
        },
      });

    if (createUserError || !createdUser?.user) {
      const msg = createUserError?.message?.toLowerCase() ?? '';
      if (msg.includes('already') || msg.includes('exists')) {
        return NextResponse.json(
          {
            error:
              'An account with this Email ID already exists. Please sign in or reset your password.',
          },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: createUserError?.message || 'Could not create user account.' },
        { status: 400 }
      );
    }

    const user = createdUser.user;

    const { error: insertGymError } = await admin.from('gyms').insert({
      id: user.id,
      gym_name: gymName,
      owner_name: ownerName,
      whatsapp_number: whatsappDigits,
      full_address: fullAddress,
      email,
      subscription_status: 'free',
      plan_expiry_date: null,
    });

    if (insertGymError) {
      await admin.auth.admin.deleteUser(user.id).catch(() => null);
      if (insertGymError.code === '23505') {
        return NextResponse.json(
          {
            error:
              'Email ID or WhatsApp number is already registered. Please sign in or reset your password.',
          },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: insertGymError.message || 'Failed to save gym profile.' },
        { status: 500 }
      );
    }

    // Send 6-digit verification OTP via Brevo
    const otpResult = await issueAndSendOtp({
      admin,
      email,
      purpose: 'signup_verification',
      gymName,
      bypassCooldown: true,
    });

    if (!otpResult.ok) {
      // Roll back user & gym so unverified accounts never get stranded on email delivery failure
      await admin.auth.admin.deleteUser(user.id).catch(() => null);
      return NextResponse.json(
        { error: otpResult.error },
        { status: otpResult.status }
      );
    }

    return NextResponse.json({
      success: true,
      email,
      emailVerified: false,
      expiresAt: otpResult.expiresAt,
    });
  } catch (error) {
    console.error('Register API error:', error);
    return NextResponse.json(
      { error: 'Unexpected error while registering your gym.' },
      { status: 500 }
    );
  }
}
