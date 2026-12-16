'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowRight,
  KeyRound,
  Loader2,
  MailSearch,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { BrandLogo } from '@/components/BrandLogo';
import { isValidIndianPhone, normalizeIndianPhone } from '@/lib/utils/gym';
import styles from '@/app/auth/auth.module.css';

type AuthMode = 'login' | 'register';
type RecoveryMode = 'none' | 'forgot-password' | 'forgot-email';

export function AuthClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialMode: AuthMode =
    searchParams.get('mode') === 'register' ? 'register' : 'login';
  const urlError = searchParams.get('error');
  const urlVerified = searchParams.get('verified');
  const urlReset = searchParams.get('reset');

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [recoveryMode, setRecoveryMode] = useState<RecoveryMode>('none');

  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register state (6 required fields)
  const [gymName, setGymName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [fullAddress, setFullAddress] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');

  // Forgot Password (Brevo 6-digit OTP) state
  const [resetEmail, setResetEmail] = useState('');
  const [resetOtpSent, setResetOtpSent] = useState(false);
  const [resetOtp, setResetOtp] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [resetCooldown, setResetCooldown] = useState(0);

  // Forgot Email ID state
  const [recoverPhone, setRecoverPhone] = useState('');
  const [recoveredHint, setRecoveredHint] = useState<{
    gymName: string;
    maskedEmail: string;
  } | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    urlError === 'verification_link_invalid'
      ? 'Your verification session expired. Please request a fresh 6-digit OTP.'
      : null
  );
  const [successMsg, setSuccessMsg] = useState<string | null>(
    urlVerified === '1'
      ? 'Email verified! Please sign in with your password.'
      : urlReset === '1'
      ? 'Password updated successfully! Sign in with your new password.'
      : null
  );

  useEffect(() => {
    if (resetCooldown <= 0) return;
    const timer = setInterval(() => {
      setResetCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resetCooldown]);

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setError(null);
    setSuccessMsg(null);
    setRecoveryMode('none');
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);

    const normalizedEmail = loginEmail.trim().toLowerCase();

    try {
      const supabase = createClient();
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password: loginPassword,
      });

      if (signInError) {
        const msgLower = signInError.message.toLowerCase();
        if (msgLower.includes('email not confirmed')) {
          // Automatically trigger/route to Brevo OTP verification so user never gets stuck
          await fetch('/api/auth/send-otp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: normalizedEmail,
              purpose: 'signup_verification',
            }),
          }).catch(() => null);

          router.push(`/auth/verify?email=${encodeURIComponent(normalizedEmail)}`);
          router.refresh();
          return;
        }
        setError(signInError.message);
        setLoading(false);
        return;
      }

      if (!data.user) {
        setError('Unable to sign in. Please try again.');
        setLoading(false);
        return;
      }

      // Check role and email verification gate on server
      const statusRes = await fetch('/api/auth/session-status');
      const statusJson = (await statusRes.json()) as {
        authenticated: boolean;
        email?: string;
        emailVerified?: boolean;
        isSuperAdmin?: boolean;
      };

      if (!statusJson.emailVerified) {
        const emailParam = encodeURIComponent(data.user.email ?? normalizedEmail);
        router.push(`/auth/verify?email=${emailParam}`);
        router.refresh();
        return;
      }

      if (statusJson.isSuperAdmin) {
        router.push('/super-admin');
        router.refresh();
        return;
      }

      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const cleanPhone = normalizeIndianPhone(whatsappNumber);
    if (!isValidIndianPhone(cleanPhone)) {
      setError('Please enter a valid 10-digit Indian WhatsApp number (starting with 6-9).');
      return;
    }

    if (regPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gym_name: gymName.trim(),
          owner_name: ownerName.trim(),
          whatsapp_number: cleanPhone,
          full_address: fullAddress.trim(),
          email: regEmail.trim().toLowerCase(),
          password: regPassword,
        }),
      });

      const payload = (await res.json()) as {
        success?: boolean;
        email?: string;
        error?: string;
      };

      if (!res.ok) {
        setError(payload.error ?? 'Registration failed. Please check your details.');
        setLoading(false);
        return;
      }

      const targetEmail = encodeURIComponent(payload.email ?? regEmail.trim().toLowerCase());
      router.push(`/auth/verify?email=${targetEmail}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unexpected registration error.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSendResetOtp(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const target = resetEmail.trim().toLowerCase();
    if (!target) {
      setError('Please enter your registered Email ID.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: target,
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
          setResetCooldown(json.retryAfterSeconds);
          setResetOtpSent(true);
        }
        setError(json.error ?? 'Failed to send password reset OTP.');
        return;
      }

      setResetOtpSent(true);
      setResetCooldown(json.cooldownSeconds ?? 45);
      setSuccessMsg(
        `6-digit password reset OTP sent to ${target}. Enter the OTP and your new password below.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send password reset OTP.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCompleteResetWithOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const target = resetEmail.trim().toLowerCase();
    const cleanOtp = resetOtp.replace(/\D/g, '').slice(0, 6);

    if (cleanOtp.length !== 6) {
      setError('Please enter the 6-digit OTP sent to your email.');
      return;
    }
    if (resetNewPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (resetNewPassword !== resetConfirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: target,
          otp: cleanOtp,
          purpose: 'password_reset',
          new_password: resetNewPassword,
        }),
      });

      const json = (await res.json()) as {
        success?: boolean;
        sessionEstablished?: boolean;
        isSuperAdmin?: boolean;
        error?: string;
      };

      if (!res.ok || !json.success) {
        setError(json.error ?? 'Could not reset password.');
        setLoading(false);
        return;
      }

      setSuccessMsg('Password updated! Redirecting you now...');
      if (json.sessionEstablished) {
        router.push(json.isSuperAdmin ? '/super-admin' : '/dashboard');
        router.refresh();
      } else {
        setLoginEmail(target);
        setRecoveryMode('none');
        setResetOtpSent(false);
        setResetOtp('');
        setResetNewPassword('');
        setResetConfirmPassword('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRecoverEmail(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setRecoveredHint(null);

    const cleanPhone = normalizeIndianPhone(recoverPhone);
    if (!isValidIndianPhone(cleanPhone)) {
      setError('Enter the 10-digit WhatsApp number used during gym registration.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/recover-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ whatsapp_number: cleanPhone }),
      });
      const json = (await res.json()) as {
        gymName?: string;
        maskedEmail?: string;
        error?: string;
      };

      if (!res.ok) {
        setError(json.error ?? 'Could not find a matching gym account.');
      } else if (json.gymName && json.maskedEmail) {
        setRecoveredHint({ gymName: json.gymName, maskedEmail: json.maskedEmail });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to recover Email ID.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={styles.authPage}>
      <header className={styles.topBar}>
        <div className={`container ${styles.topBarInner}`}>
          <BrandLogo href="/" size="sm" />
          <Link href="/" className={styles.backLink}>
            ← Back to Home
          </Link>
        </div>
      </header>

      <main className={styles.main}>
        <div className={`card ${styles.authCard}`}>
          <div className={styles.tabs} role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`${styles.tabBtn} ${mode === 'login' ? styles.tabBtnActive : ''}`}
              onClick={() => switchMode('login')}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={`${styles.tabBtn} ${mode === 'register' ? styles.tabBtnActive : ''}`}
              onClick={() => switchMode('register')}
            >
              Register New Gym
            </button>
          </div>

          {error && (
            <div className="errorAlert" style={{ marginBottom: 16 }}>
              {error}
            </div>
          )}
          {successMsg && (
            <div className="successAlert" style={{ marginBottom: 16 }}>
              {successMsg}
            </div>
          )}

          {mode === 'login' ? (
            <>
              <h1 className={styles.heading}>Welcome back to your Gym Khata</h1>
              <p className={styles.subheading}>
                Sign in with your registered email and password to manage members and reminders.
              </p>

              <form onSubmit={handleLogin} className={styles.form}>
                <div>
                  <label htmlFor="login-email" className="fieldLabel">
                    Email ID
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    className="inputField"
                    placeholder="owner@yourgym.com"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                  />
                </div>

                <div>
                  <label htmlFor="login-password" className="fieldLabel">
                    Password
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    required
                    className="inputField"
                    placeholder="Enter your password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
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
                      <span>Signing in...</span>
                    </>
                  ) : (
                    <>
                      <span>Sign In to Dashboard</span>
                      <ArrowRight size={18} />
                    </>
                  )}
                </button>
              </form>

              <div className={styles.recoveryRow}>
                <button
                  type="button"
                  className={styles.linkBtn}
                  onClick={() => {
                    setError(null);
                    setSuccessMsg(null);
                    setResetOtpSent(false);
                    setResetOtp('');
                    setResetNewPassword('');
                    setResetConfirmPassword('');
                    if (!resetEmail && loginEmail) {
                      setResetEmail(loginEmail);
                    }
                    setRecoveryMode(
                      recoveryMode === 'forgot-password' ? 'none' : 'forgot-password'
                    );
                  }}
                >
                  Forgot Password?
                </button>
                <button
                  type="button"
                  className={styles.linkBtn}
                  onClick={() => {
                    setError(null);
                    setSuccessMsg(null);
                    setRecoveredHint(null);
                    setRecoveryMode(
                      recoveryMode === 'forgot-email' ? 'none' : 'forgot-email'
                    );
                  }}
                >
                  Forgot Email ID?
                </button>
              </div>

              {recoveryMode === 'forgot-password' && (
                <div className={styles.recoveryBox}>
                  <div className={styles.recoveryHeader}>
                    <span className={styles.recoveryTitle}>
                      <KeyRound size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                      Reset Password with 6-Digit OTP
                    </span>
                    <button
                      type="button"
                      className={styles.closeTextBtn}
                      onClick={() => setRecoveryMode('none')}
                    >
                      Close
                    </button>
                  </div>

                  {!resetOtpSent ? (
                    <form onSubmit={handleSendResetOtp} className={styles.form}>
                      <p className={styles.hintText}>
                        Enter your registered Email ID to receive a 6-digit password reset OTP.
                      </p>
                      <input
                        type="email"
                        required
                        className="inputField"
                        placeholder="Enter registered Email ID"
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                      />
                      <button type="submit" disabled={loading} className="btnSecondary">
                        {loading ? 'Sending OTP...' : 'Send 6-Digit Reset OTP'}
                      </button>
                      <Link
                        href={`/auth/reset-password${
                          resetEmail ? `?email=${encodeURIComponent(resetEmail.trim())}` : ''
                        }`}
                        className={styles.hintText}
                        style={{ textDecoration: 'underline' }}
                      >
                        Already have an OTP? Open dedicated reset page →
                      </Link>
                    </form>
                  ) : (
                    <form onSubmit={handleCompleteResetWithOtp} className={styles.form}>
                      <p className={styles.hintText}>
                        Enter the 6-digit OTP sent to <strong style={{ color: '#FFFFFF' }}>{resetEmail}</strong> and choose a new password.
                      </p>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        required
                        className={`inputField mono ${styles.otpInput}`}
                        placeholder="123456"
                        value={resetOtp}
                        onChange={(e) =>
                          setResetOtp(e.target.value.replace(/\D/g, '').slice(0, 6))
                        }
                      />
                      <input
                        type="password"
                        required
                        minLength={6}
                        className="inputField"
                        placeholder="New password (min 6 characters)"
                        value={resetNewPassword}
                        onChange={(e) => setResetNewPassword(e.target.value)}
                      />
                      <input
                        type="password"
                        required
                        minLength={6}
                        className="inputField"
                        placeholder="Confirm new password"
                        value={resetConfirmPassword}
                        onChange={(e) => setResetConfirmPassword(e.target.value)}
                      />
                      <button type="submit" disabled={loading} className="btnPrimary">
                        {loading ? 'Updating Password...' : 'Verify OTP & Update Password'}
                      </button>
                      <button
                        type="button"
                        disabled={loading || resetCooldown > 0}
                        onClick={() => handleSendResetOtp()}
                        className="btnSecondary"
                      >
                        <RefreshCw size={14} />
                        <span>
                          {resetCooldown > 0
                            ? `Resend OTP in ${resetCooldown}s`
                            : 'Resend 6-Digit OTP'}
                        </span>
                      </button>
                    </form>
                  )}
                </div>
              )}

              {recoveryMode === 'forgot-email' && (
                <form onSubmit={handleRecoverEmail} className={styles.recoveryBox}>
                  <div className={styles.recoveryHeader}>
                    <span className={styles.recoveryTitle}>
                      <MailSearch size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                      Find Registered Email ID
                    </span>
                    <button
                      type="button"
                      className={styles.closeTextBtn}
                      onClick={() => setRecoveryMode('none')}
                    >
                      Close
                    </button>
                  </div>
                  <p className={styles.hintText}>
                    Enter the 10-digit Owner WhatsApp Number linked to your gym account.
                  </p>
                  <div className={styles.phoneWrap}>
                    <span className={styles.phonePrefix}>+91</span>
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      className={styles.phoneInput}
                      placeholder="9876543210"
                      value={recoverPhone}
                      onChange={(e) =>
                        setRecoverPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                      }
                    />
                  </div>
                  <button type="submit" disabled={loading} className="btnSecondary">
                    {loading ? 'Searching...' : 'Look Up Email ID'}
                  </button>

                  {recoveredHint && (
                    <div className="successAlert">
                      Gym found: <strong>{recoveredHint.gymName}</strong>
                      <br />
                      Registered Email ID:{' '}
                      <strong className="mono">{recoveredHint.maskedEmail}</strong>
                    </div>
                  )}
                </form>
              )}
            </>
          ) : (
            <>
              <h1 className={styles.heading}>Register your Gym Free</h1>
              <p className={styles.subheading}>
                Start with 5 free members. We&apos;ll send a 6-digit OTP to verify your email.
              </p>

              <form onSubmit={handleRegister} className={styles.form}>
                <div className={styles.twoCol}>
                  <div>
                    <label htmlFor="gym-name" className="fieldLabel">
                      Gym Name *
                    </label>
                    <input
                      id="gym-name"
                      type="text"
                      required
                      className="inputField"
                      placeholder="Iron Pulse Fitness"
                      value={gymName}
                      onChange={(e) => setGymName(e.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor="owner-name" className="fieldLabel">
                      Owner Name *
                    </label>
                    <input
                      id="owner-name"
                      type="text"
                      required
                      className="inputField"
                      placeholder="Rahul Verma"
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="owner-whatsapp" className="fieldLabel">
                    Owner WhatsApp Number (10-digit Indian) *
                  </label>
                  <div className={styles.phoneWrap}>
                    <span className={styles.phonePrefix}>+91</span>
                    <input
                      id="owner-whatsapp"
                      type="tel"
                      required
                      maxLength={10}
                      className={styles.phoneInput}
                      placeholder="9876543210"
                      value={whatsappNumber}
                      onChange={(e) =>
                        setWhatsappNumber(e.target.value.replace(/\D/g, '').slice(0, 10))
                      }
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="full-address" className="fieldLabel">
                    Full Address with Pincode *
                  </label>
                  <textarea
                    id="full-address"
                    required
                    rows={2}
                    className="textareaField"
                    placeholder="2nd Floor, MG Road, Near City Mall, Pune - 411001"
                    value={fullAddress}
                    onChange={(e) => setFullAddress(e.target.value)}
                  />
                </div>

                <div>
                  <label htmlFor="reg-email" className="fieldLabel">
                    Email ID *
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    required
                    className="inputField"
                    placeholder="owner@ironpulse.in"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                  />
                </div>

                <div>
                  <label htmlFor="reg-password" className="fieldLabel">
                    Password (min 6 characters) *
                  </label>
                  <input
                    id="reg-password"
                    type="password"
                    required
                    minLength={6}
                    className="inputField"
                    placeholder="Create a strong password"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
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
                      <span>Creating Gym Account...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck size={18} />
                      <span>Create Free Gym Account</span>
                    </>
                  )}
                </button>
              </form>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
