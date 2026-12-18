'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Lock, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import styles from '@/app/super-admin/super-admin.module.css';

export function SuperAdminLoginCard() {
  const router = useRouter();
  const [adminId, setAdminId] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/super-admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminId: adminId.trim(),
          password,
        }),
      });

      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        setError(json.error ?? 'Invalid Super Admin credentials.');
        setLoading(false);
        return;
      }

      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to authenticate Super Admin.');
      setLoading(false);
    }
  }

  return (
    <div className={styles.loginPage}>
      <header className={styles.header}>
        <div className={`container ${styles.headerInner}`}>
          <BrandLogo href="/" size="sm" />
          <span className={styles.adminPill}>
            <Lock size={13} />
            <span>Founders Only</span>
          </span>
        </div>
      </header>

      <main className={styles.loginMain}>
        <div className={`card ${styles.loginCard}`}>
          <div className={styles.loginBadge}>
            <ShieldCheck size={14} />
            <span>Gym KhataBook Internal Access - Founders Only</span>
          </div>

          <h1 className={styles.loginTitle}>Gym KhataBook Super Admin</h1>
          <p className={styles.loginSubtitle}>
            Sign in with your dedicated Super Admin credentials to manage registered gyms and
            subscriptions.
          </p>

          {error && (
            <div className="errorAlert" style={{ marginBottom: 16 }}>
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className={styles.form}>
            <div>
              <label htmlFor="super-admin-id" className="fieldLabel">
                Super Admin ID
              </label>
              <input
                id="super-admin-id"
                type="text"
                autoComplete="username"
                required
                className="inputField"
                placeholder="Enter Super Admin ID"
                value={adminId}
                onChange={(e) => setAdminId(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="super-admin-password" className="fieldLabel">
                Super Admin Password
              </label>
              <input
                id="super-admin-password"
                type="password"
                autoComplete="current-password"
                required
                className="inputField"
                placeholder="Enter Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className={`btnPrimary ${styles.loginSubmitBtn}`}
            >
              {loading ? (
                <>
                  <Loader2 size={18} />
                  <span>Authenticating...</span>
                </>
              ) : (
                <>
                  <ShieldCheck size={18} />
                  <span>Authenticate Super Admin</span>
                </>
              )}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
