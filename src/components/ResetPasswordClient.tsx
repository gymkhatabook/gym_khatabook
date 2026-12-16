'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { KeyRound, Loader2, RefreshCw } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import styles from '@/app/auth/auth.module.css';

export function ResetPasswordClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialEmail = searchParams.get('email') || '';

  const [email, setEmail] = useState(initialEmail);
  const [otpSent, setOtpSent] = useState(Boolean(initialEmail));
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  async function handleSendOtp(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setError(null);
    setSuccess(null);

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setError('Please enter your registered Email ID.');
      return;
    }

    setSendingOtp(true);
    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: normalizedEmail,
          purpose: 'password_reset',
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
          setOtpSent(true);
        }
        setError(json.error ?? 'Could not send reset OTP.');
        return;
      }

      setOtpSent(true);
      setCooldown(json.cooldownSeconds ?? 45);
      setSuccess(`6-digit reset OTP sent to ${normalizedEmail}. Check your inbox and spam folder.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset OTP.');
    } finally {
      setSendingOtp(false);
    }
  }

  async function handleUpdatePassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const normalizedEmail = email.trim().toLowerCase();
    const cleanOtp = otp.replace(/\D/g, '').slice(0, 6);

    if (!normalizedEmail) {
      setError('Please enter your registered Email ID.');
      return;
    }
    if (cleanOtp.length !== 6) {
      setError('Please enter the 6-digit OTP code from your email.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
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
          purpose: 'password_reset',
          new_password: password,
        }),
      });

      const json = (await res.json()) as {
        success?: boolean;
        sessionEstablished?: boolean;
        isSuperAdmin?: boolean;
        error?: string;
      };

      if (!res.ok || !json.success) {
        setError(json.error ?? 'Unable to reset password.');
        setLoading(false);
        return;
      }

      setSuccess('Password updated! Redirecting...');
      if (json.sessionEstablished) {
        router.push(json.isSuperAdmin ? '/super-admin' : '/dashboard');
      } else {
        router.push('/auth?mode=login&reset=1');
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={styles.authPage}>
      <header className={styles.topBar}>
        <div className={`container ${styles.topBarInner}`}>
          <BrandLogo href="/" size="sm" />
          <Link href="/auth?tab=login" className={styles.backLink}>
            Sign In
          </Link>
        </div>
      </header>

      <main className={styles.main}>
        <div className={`card ${styles.authCard}`}>
          <h1 className={styles.heading}>Reset Password with 6-Digit OTP</h1>
          <p className={styles.subheading}>
            Verify your Email ID using a 6-digit OTP code and set a new password.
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

          {!otpSent ? (
            <form onSubmit={handleSendOtp} className={styles.form}>
              <div>
                <label htmlFor="reset-email" className="fieldLabel">
                  Registered Email ID
                </label>
                <input
                  id="reset-email"
                  type="email"
                  required
                  className="inputField"
                  placeholder="owner@yourgym.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <button
                type="submit"
                disabled={sendingOtp}
                className={`btnPrimary ${styles.submitBtn}`}
              >
                {sendingOtp ? 'Sending OTP...' : 'Send 6-Digit Reset OTP'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleUpdatePassword} className={styles.form}>
              <div>
                <label htmlFor="reset-email-ro" className="fieldLabel">
                  Registered Email ID
                </label>
                <input
                  id="reset-email-ro"
                  type="email"
                  required
                  className="inputField"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div>
                <label htmlFor="reset-otp" className="fieldLabel">
                  6-Digit OTP Code
                </label>
                <input
                  id="reset-otp"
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

              <div>
                <label htmlFor="new-pass" className="fieldLabel">
                  New Password (min 6 characters)
                </label>
                <input
                  id="new-pass"
                  type="password"
                  required
                  minLength={6}
                  className="inputField"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              <div>
                <label htmlFor="confirm-pass" className="fieldLabel">
                  Confirm New Password
                </label>
                <input
                  id="confirm-pass"
                  type="password"
                  required
                  minLength={6}
                  className="inputField"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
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
                    <span>Updating Password...</span>
                  </>
                ) : (
                  <>
                    <KeyRound size={18} />
                    <span>Verify OTP &amp; Update Password</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={sendingOtp || cooldown > 0}
                onClick={() => handleSendOtp()}
                className="btnSecondary"
              >
                <RefreshCw size={15} />
                <span>
                  {sendingOtp
                    ? 'Sending OTP...'
                    : cooldown > 0
                    ? `Resend OTP in ${cooldown}s`
                    : 'Resend 6-Digit OTP'}
                </span>
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
