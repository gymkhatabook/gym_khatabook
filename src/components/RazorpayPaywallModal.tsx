'use client';

import { useState } from 'react';
import { Check, Lock, ShieldCheck, Sparkles, X } from 'lucide-react';
import { loadRazorpayCheckoutScript } from '@/lib/razorpay/loadCheckout';
import type { Gym } from '@/types/database';
import styles from './RazorpayPaywallModal.module.css';

interface RazorpayPaywallModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (updatedGym: Gym) => void;
  reason?: 'free_limit' | 'expired';
}

export function RazorpayPaywallModal({
  isOpen,
  onClose,
  onSuccess,
  reason = 'free_limit',
}: RazorpayPaywallModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  async function handleStartPayment() {
    setError(null);
    setLoading(true);

    try {
      const scriptLoaded = await loadRazorpayCheckoutScript();
      if (!scriptLoaded || !window.Razorpay) {
        setError('Unable to load Razorpay Checkout. Check your internet connection.');
        setLoading(false);
        return;
      }

      const orderRes = await fetch('/api/razorpay/create-order', {
        method: 'POST',
      });
      const orderData = (await orderRes.json()) as {
        orderId?: string;
        amount?: number;
        currency?: string;
        keyId?: string;
        gymName?: string;
        ownerName?: string;
        email?: string;
        whatsapp?: string;
        error?: string;
      };

      if (!orderRes.ok || !orderData.orderId || !orderData.keyId) {
        setError(orderData.error ?? 'Could not initiate Razorpay order.');
        setLoading(false);
        return;
      }

      const razorpay = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amount ?? 19900,
        currency: orderData.currency ?? 'INR',
        name: 'Gym KhataBook',
        description: 'Pro Plan — Unlimited Members (30 Days)',
        order_id: orderData.orderId,
        prefill: {
          name: orderData.ownerName,
          email: orderData.email,
          contact: orderData.whatsapp ? `+91${orderData.whatsapp}` : undefined,
        },
        theme: {
          color: '#F27D3B',
        },
        handler: async (response) => {
          try {
            const verifyRes = await fetch('/api/razorpay/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(response),
            });
            const verifyJson = (await verifyRes.json()) as {
              success?: boolean;
              gym?: Gym;
              error?: string;
            };

            if (!verifyRes.ok || !verifyJson.gym) {
              setError(verifyJson.error ?? 'Payment verification failed.');
              setLoading(false);
              return;
            }

            setLoading(false);
            onSuccess(verifyJson.gym);
          } catch {
            setError('Payment verification failed. Please contact support if charged.');
            setLoading(false);
          }
        },
        modal: {
          ondismiss: () => {
            setLoading(false);
          },
        },
      });

      razorpay.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment initialization failed.');
      setLoading(false);
    }
  }

  return (
    <div className={styles.backdrop} role="dialog" aria-modal="true" aria-label="Upgrade to Pro Plan">
      <div className={`card ${styles.modal}`}>
        <button
          type="button"
          className={styles.closeBtn}
          onClick={onClose}
          aria-label="Dismiss paywall"
        >
          <X size={16} />
        </button>

        <div className={styles.badge}>
          <Lock size={13} />
          <span>
            {reason === 'free_limit' ? '5 Free Members Limit Reached' : 'Subscription Renewal'}
          </span>
        </div>

        <h2 className={styles.title}>Unlock Unlimited Members</h2>
        <p className={styles.subtitle}>
          {reason === 'free_limit'
            ? 'You have added 5 members on the Free Starter plan. Upgrade for ₹199 to add your 6th member and unlock unlimited members for 30 days.'
            : 'Renew your Gym KhataBook Pro plan for ₹199 to unlock dashboard access for the next 30 days.'}
        </p>

        <div className={styles.priceBox}>
          <div>
            <span className={styles.price}>₹199</span>
          </div>
          <span className={styles.period}>for 30 days • Instant activation</span>
        </div>

        <ul className={styles.features}>
          <li>
            <Check size={16} style={{ color: 'var(--accent-whatsapp)' }} />
            <span>Add unlimited gym members</span>
          </li>
          <li>
            <Check size={16} style={{ color: 'var(--accent-whatsapp)' }} />
            <span>Unlimited 1-click WhatsApp renewal reminders</span>
          </li>
          <li>
            <Check size={16} style={{ color: 'var(--accent-whatsapp)' }} />
            <span>Monthly revenue &amp; permanent member search</span>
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
          onClick={handleStartPayment}
          className={`btnPrimary ${styles.payBtn}`}
        >
          <Sparkles size={17} />
          <span>{loading ? 'Opening Razorpay...' : 'Pay ₹199 via Razorpay'}</span>
        </button>

        <p className={styles.note}>
          <ShieldCheck size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
          Secured by Razorpay (UPI, Cards, NetBanking). Closing this modal will not add a 6th
          member.
        </p>
      </div>
    </div>
  );
}
