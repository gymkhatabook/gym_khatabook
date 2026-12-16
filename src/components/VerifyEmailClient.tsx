'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle2, Loader2, MailCheck, RefreshCw } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { BrandLogo } from '@/components/BrandLogo';
import styles from '@/app/auth/auth.module.css';

interface VerifyEmailClientProps {
  initialEmail: string;
}

export function VerifyEmailClient({ initialEmail }: VerifyEmailClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryEmail = searchParams.get('email') || initialEmail;

  const [emailInput, setEmailInput] = useState(queryEmail);
  const email = queryEmail || emailInput;
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const normalizedEmail = email.trim().toLowerCase();
    const cleanOtp = otp.replace(/\D/g, '').slice(0, 6);

    if (!normalizedEmail) {
      setError('Please enter the registered Email ID.');
      return;
    }
    if (cleanOtp.length !== 6) {
      setError('Please enter the 6-digit OTP code sent to your email.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: normalizedEmail,
          otp: cleanOtp,
          purpose: 'signup_verification',
        }),
      });

      const json = (await res.json()) as {
        success?: boolean;
        sessionEstablished?: boolean;
        isSuperAdmin?: boolean;
        error?: string;
      };

      if (!res.ok || !json.success) {
        setError(json.error ?? 'OTP verification failed. Please check the code and try again.');
        setLoading(false);
        return;
      }

      setSuccess('Email verified successfully! Opening your account...');
      if (json.sessionEstablished) {
        router.push(json.isSuperAdmin ? '/super-admin' : '/dashboard');
      } else {
        router.push('/auth?mode=login&verified=1');
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setError('Please enter your registered Email ID first.');
      return;
    }

    setError(null);
    setSuccess(null);
    setResending(true);

    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: normalizedEmail,
          purpose: 'signup_verification',
        }),
      });

      const json = (await res.json()) as {
        success?: boolean;
        cooldownSeconds?: number;
        retryAfterSeconds?: number;
        error?: string;
      };

      if (!res.ok) {
        if (json.retryAfterSeconds) {
          setCooldown(json.retryAfterSeconds);
        }
        setError(json.error ?? 'Could not resend OTP right now.');
        return;
      }

      setCooldown(json.cooldownSeconds ?? 45);
      setSuccess(`A new 6-digit OTP has been sent to ${normalizedEmail}. Check your inbox and spam folder.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend OTP email.');
    } finally {
      setResending(false);
    }
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut().catch(() => null);
    router.push('/auth');
    router.refresh();
  }

  return (
    <div className={styles.authPage}>
      <header className={styles.topBar}>
        <div className={`container ${styles.topBarInner}`}>
          <BrandLogo href="/" size="sm" />
          <button type="button" onClick={handleSignOut} className={styles.closeTextBtn}>
            Back to Auth
          </button>
        </div>
      </header>

      <main className={styles.main}>
        <div className={`card ${styles.authCard}`}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <MailCheck size={24} style={{ color: 'var(--accent-whatsapp)' }} />
            <h1 className={styles.heading} style={{ marginBottom: 0 }}>
              Verify your Email ID
            </h1>
          </div>

          <p className={styles.subheading}>
            We sent a 6-digit verification code via email to{' '}
            <strong style={{ color: '#FFFFFF' }}>{email || 'your email address'}</strong>. Enter
            the code below to activate your Gym KhataBook dashboard.
          </p>

          {error && (
            <div className="errorAlert" style={{ marginBottom: 16 }}>
              {error}
            </div>
          )}
          {success && (
            <div className="successAlert" style={{ marginBottom: 16 }}>
              {success}
            </div>
          )}

          <form onSubmit={handleVerifyOtp} className={styles.form}>
            {!queryEmail && (
              <div>
                <label htmlFor="verify-email" className="fieldLabel">
                  Registered Email ID
                </label>
                <input
                  id="verify-email"
                  type="email"
                  required
                  className="inputField"
                  placeholder="owner@yourgym.com"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                />
              </div>
            )}

            <div>
              <label htmlFor="email-otp" className="fieldLabel">
                6-Digit Verification OTP
              </label>
              <input
                id="email-otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                className={`inputField mono ${styles.otpInput}`}
                placeholder="123456"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className={`btnPrimary ${styles.submitBtn}`}
            >
              {loading ? (
                <>
                  <Loader2 size={18} />
                  <span>Verifying OTP...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={18} />
                  <span>Verify 6-Digit OTP &amp; Continue</span>
                </>
              )}
            </button>
          </form>

          <div className={styles.actionStack}>
            <button
              type="button"
              disabled={resending || cooldown > 0}
              onClick={handleResend}
              className="btnSecondary"
            >
              <RefreshCw size={15} />
              <span>
                {resending
                  ? 'Sending OTP...'
                  : cooldown > 0
                  ? `Resend OTP in ${cooldown}s`
                  : 'Resend 6-Digit OTP'}
              </span>
            </button>
          </div>

          <div style={{ marginTop: 18, textAlign: 'center' }}>
            <Link href="/auth?mode=login" className={styles.backLink}>
              Back to Sign In
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
