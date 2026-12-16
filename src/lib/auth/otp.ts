import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { sendOtpEmail, type OtpEmailPurpose } from '@/lib/email/brevo';

export const OTP_EXPIRY_MINUTES = 10;
export const OTP_RESEND_COOLDOWN_SECONDS = 45;
export const OTP_MAX_ATTEMPTS = 5;

export function generateSixDigitOtp(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

function getOtpHmacSecret(): string {
  return (
    process.env.OTP_HMAC_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    'gym-khatabook-otp-dev-secret'
  );
}

export function hashOtp(email: string, purpose: OtpEmailPurpose, otp: string): string {
  const normalizedEmail = email.trim().toLowerCase();
  return crypto
    .createHmac('sha256', getOtpHmacSecret())
    .update(`${normalizedEmail}:${purpose}:${otp}`)
    .digest('hex');
}

export function verifyOtpHash(
  email: string,
  purpose: OtpEmailPurpose,
  otp: string,
  storedHash: string
): boolean {
  const candidate = hashOtp(email, purpose, otp);
  const candidateBuf = Buffer.from(candidate, 'utf8');
  const storedBuf = Buffer.from(storedHash, 'utf8');
  if (candidateBuf.length !== storedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(candidateBuf, storedBuf);
}

export async function issueAndSendOtp(params: {
  admin: SupabaseClient;
  email: string;
  purpose: OtpEmailPurpose;
  gymName?: string;
  bypassCooldown?: boolean;
}): Promise<
  | { ok: true; expiresAt: string; cooldownSeconds: number }
  | { ok: false; status: number; error: string; retryAfterSeconds?: number }
> {
  const email = params.email.trim().toLowerCase();
  const now = new Date();

  if (!params.bypassCooldown) {
    const { data: latestOtp } = await params.admin
      .from('email_otps')
      .select('id, created_at')
      .eq('email', email)
      .eq('purpose', params.purpose)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (latestOtp?.created_at) {
      const elapsedSeconds = Math.floor(
        (now.getTime() - new Date(latestOtp.created_at).getTime()) / 1000
      );
      if (elapsedSeconds < OTP_RESEND_COOLDOWN_SECONDS) {
        const retryAfterSeconds = OTP_RESEND_COOLDOWN_SECONDS - elapsedSeconds;
        return {
          ok: false,
          status: 429,
          retryAfterSeconds,
          error: `Please wait ${retryAfterSeconds}s before requesting another OTP.`,
        };
      }
    }
  }

  // Invalidate any prior unused OTPs for this email & purpose
  await params.admin
    .from('email_otps')
    .update({ used_at: now.toISOString() })
    .eq('email', email)
    .eq('purpose', params.purpose)
    .is('used_at', null);

  const otp = generateSixDigitOtp();
  const otpHash = hashOtp(email, params.purpose, otp);
  const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000).toISOString();

  const { data: insertedOtp, error: insertError } = await params.admin
    .from('email_otps')
    .insert({
      email,
      purpose: params.purpose,
      otp_hash: otpHash,
      expires_at: expiresAt,
      attempts: 0,
      max_attempts: OTP_MAX_ATTEMPTS,
    })
    .select('id')
    .single();

  if (insertError || !insertedOtp) {
    return {
      ok: false,
      status: 500,
      error: insertError?.message || 'Unable to generate verification OTP.',
    };
  }

  try {
    await sendOtpEmail({
      email,
      otp,
      purpose: params.purpose,
      gymName: params.gymName,
      expiryMinutes: OTP_EXPIRY_MINUTES,
    });
  } catch (err) {
    // Clean up failed send row so user can retry immediately without hitting cooldown
    await params.admin.from('email_otps').delete().eq('id', insertedOtp.id);
    return {
      ok: false,
      status: 502,
      error:
        err instanceof Error
          ? err.message
          : 'Failed to deliver OTP email via Brevo.',
    };
  }

  return {
    ok: true,
    expiresAt,
    cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
  };
}

export async function findAuthUserByEmail(
  admin: SupabaseClient,
  email: string
): Promise<{ id: string; email: string; emailConfirmedAt: string | null } | null> {
  const normalized = email.trim().toLowerCase();

  let page = 1;
  const perPage = 200;
  while (page <= 10) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error || !data?.users?.length) break;

    const match = data.users.find(
      (u) => u.email?.trim().toLowerCase() === normalized
    );
    if (match) {
      return {
        id: match.id,
        email: match.email ?? normalized,
        emailConfirmedAt: match.email_confirmed_at ?? null,
      };
    }

    if (data.users.length < perPage) break;
    page += 1;
  }

  return null;
}
