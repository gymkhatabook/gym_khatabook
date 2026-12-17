'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Lock, LogOut, ShieldCheck, Sparkles } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { loadRazorpayCheckoutScript } from '@/lib/razorpay/loadCheckout';
import { formatReadableDate } from '@/lib/utils/gym';
import type { Gym } from '@/types/database';
import styles from '@/app/auth/auth.module.css';

interface SubscriptionExpiredClientProps {
  gym: Gym;
}

export function SubscriptionExpiredClient({ gym }: SubscriptionExpiredClientProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRenewNow() {
    setError(null);
    setLoading(true);
    try {
      const loaded = await loadRazorpayCheckoutScript();
      if (!loaded || !window.Razorpay) {
        setError('Unable to load Razorpay Checkout. Please check your connection.');
        setLoading(false);
        return;
      }

      const orderRes = await fetch('/api/razorpay/create-order', { method: 'POST' });
      const orderData = (await orderRes.json()) as {
        orderId?: string;
        amount?: number;
        currency?: string;
        keyId?: string;
        ownerName?: string;
        email?: string;
        whatsapp?: string;
        error?: string;
      };

      if (!orderRes.ok || !orderData.orderId || !orderData.keyId) {
        setError(orderData.error ?? 'Unable to create Razorpay order.');
        setLoading(false);
        return;
      }

      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amount ?? 19900,
        currency: orderData.currency ?? 'INR',
        name: 'Gym KhataBook',
        description: '30-Day Pro Plan Renewal (₹199)',
        order_id: orderData.orderId,
        prefill: {
          name: orderData.ownerName,
          email: orderData.email,
          contact: orderData.whatsapp ? `+91${orderData.whatsapp}` : undefined,
        },
        theme: { color: '#F27D3B' },
        handler: async (response) => {
          const verifyRes = await fetch('/api/razorpay/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(response),
          });
          const verifyJson = (await verifyRes.json()) as {
            success?: boolean;
            error?: string;
          };

          if (!verifyRes.ok || !verifyJson.success) {
            setError(verifyJson.error ?? 'Payment verification failed.');
            setLoading(false);
            return;
          }

          router.push('/dashboard');
          router.refresh();
        },
        modal: {
          ondismiss: () => setLoading(false),
        },
      });

      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start renewal.');
      setLoading(false);
    }
  }

  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      router.push('/auth?tab=login');
    } catch {
      setSigningOut(false);
    }
  }

  return (
    <div className={styles.authPage}>
      <header className={styles.topBar}>
        <div className={`container ${styles.topBarInner}`}>
          <BrandLogo href="/" size="sm" />
          <button
            type="button"
            disabled={signingOut}
            onClick={handleSignOut}
            className="btnSecondary"
          >
            <LogOut size={15} />
            <span>{signingOut ? 'Signing out...' : 'Sign Out'}</span>
          </button>
        </div>
      </header>

      <main className={styles.main}>
        <div className={`card ${styles.authCard}`}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              backgroundColor: 'var(--danger-soft)',
              color: '#FCA5A5',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              borderRadius: '9999px',
              padding: '5px 12px',
              fontSize: '0.8rem',
              fontWeight: 700,
              marginBottom: 14,
            }}
          >
            <Lock size={13} />
            <span>30-Day Subscription Expired</span>
          </div>

          <h1 className={styles.heading}>Renew {gym.gym_name} to Continue</h1>
          <p className={styles.subheading}>
            Your 30-day plan ended{' '}
            {gym.plan_expiry_date ? `on ${formatReadableDate(gym.plan_expiry_date)}` : ''}. All
            your member records and payment history are safely preserved. Complete the ₹199
            renewal to unlock your dashboard immediately.
          </p>

          <div
            style={{
              backgroundColor: 'var(--bg-input)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 12,
              padding: '16px 18px',
              display: 'flex',
              alignItems: 'baseline',
              justifyContent: 'space-between',
              marginBottom: 18,
            }}
          >
            <span style={{ fontSize: '2rem', fontWeight: 800 }}>₹199</span>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              30 Days • Unlimited Members
            </span>
          </div>

          <ul
            style={{
              listStyle: 'none',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              marginBottom: 20,
              fontSize: '0.92rem',
            }}
          >
            <li style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Check size={16} style={{ color: 'var(--accent-whatsapp)' }} />
              <span>Instant access to all existing members &amp; history</span>
            </li>
            <li style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Check size={16} style={{ color: 'var(--accent-whatsapp)' }} />
              <span>Unlimited 1-click WhatsApp expiry reminders</span>
            </li>
            <li style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Check size={16} style={{ color: 'var(--accent-whatsapp)' }} />
              <span>Monthly revenue analytics &amp; instant search</span>
            </li>
          </ul>

          {error && (
            <div className="errorAlert" style={{ marginBottom: 14 }}>
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={handleRenewNow}
            className={`btnPrimary ${styles.submitBtn}`}
          >
            <Sparkles size={18} />
            <span>{loading ? 'Opening Razorpay...' : 'Renew Now for ₹199'}</span>
          </button>

          <p
            style={{
              marginTop: 14,
              textAlign: 'center',
              fontSize: '0.8rem',
              color: 'var(--text-dim)',
            }}
          >
            <ShieldCheck size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
            Secured by Razorpay • Instant 30-day unlock
          </p>
        </div>
      </main>
    </div>
  );
}
