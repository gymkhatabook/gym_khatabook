'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { addDays, format } from 'date-fns';
import {
  Edit3,
  Lock,
  LogOut,
  Search,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { formatReadableDate } from '@/lib/utils/gym';
import type { SubscriptionStatus, SuperAdminGymRow } from '@/types/database';
import styles from '@/app/super-admin/super-admin.module.css';

interface SuperAdminClientProps {
  initialGyms: SuperAdminGymRow[];
  adminEmail: string;
  initialNowMs: number;
}

export function SuperAdminClient({
  initialGyms,
  adminEmail,
  initialNowMs,
}: SuperAdminClientProps) {
  const router = useRouter();
  const [gyms, setGyms] = useState<SuperAdminGymRow[]>(initialGyms);
  const [query, setQuery] = useState('');
  const [editingGym, setEditingGym] = useState<SuperAdminGymRow | null>(null);

  // Edit form fields (ID is strictly read-only)
  const [gymName, setGymName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [fullAddress, setFullAddress] = useState('');
  const [email, setEmail] = useState('');
  const [subscriptionStatus, setSubscriptionStatus] = useState<SubscriptionStatus>('free');
  const [planExpiryDate, setPlanExpiryDate] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredGyms = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return gyms;
    return gyms.filter(
      (g) =>
        g.gym_name.toLowerCase().includes(q) ||
        g.owner_name.toLowerCase().includes(q) ||
        g.email.toLowerCase().includes(q) ||
        g.whatsapp_number.includes(q) ||
        g.id.toLowerCase().includes(q)
    );
  }, [gyms, query]);

  const totalMembersAcrossPlatform = useMemo(
    () => gyms.reduce((acc, g) => acc + g.total_member_count, 0),
    [gyms]
  );

  const [nowMs] = useState(initialNowMs);

  const activePaidCount = useMemo(
    () =>
      gyms.filter(
        (g) =>
          g.subscription_status === 'active' &&
          g.plan_expiry_date &&
          new Date(g.plan_expiry_date).getTime() > nowMs
      ).length,
    [gyms, nowMs]
  );

  function openEditModal(gym: SuperAdminGymRow) {
    setEditingGym(gym);
    setGymName(gym.gym_name);
    setOwnerName(gym.owner_name);
    setWhatsappNumber(gym.whatsapp_number);
    setFullAddress(gym.full_address);
    setEmail(gym.email);
    setSubscriptionStatus(gym.subscription_status);
    setPlanExpiryDate(
      gym.plan_expiry_date ? format(new Date(gym.plan_expiry_date), 'yyyy-MM-dd') : ''
    );
    setError(null);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editingGym) return;

    setSaving(true);
    setError(null);
    try {
      const expiryIso = planExpiryDate
        ? new Date(`${planExpiryDate}T23:59:59.000Z`).toISOString()
        : null;

      const res = await fetch(`/api/super-admin/gyms/${editingGym.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gym_name: gymName.trim(),
          owner_name: ownerName.trim(),
          whatsapp_number: whatsappNumber.trim(),
          full_address: fullAddress.trim(),
          email: email.trim().toLowerCase(),
          subscription_status: subscriptionStatus,
          plan_expiry_date: expiryIso,
        }),
      });

      const json = (await res.json()) as {
        gym?: SuperAdminGymRow;
        error?: string;
      };

      if (!res.ok || !json.gym) {
        setError(json.error ?? 'Failed to save changes.');
        setSaving(false);
        return;
      }

      setGyms((prev) => prev.map((item) => (item.id === json.gym!.id ? json.gym! : item)));
      setEditingGym(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unexpected save error.');
    } finally {
      setSaving(false);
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

  function getStatusClass(status: SubscriptionStatus) {
    if (status === 'active') return styles.statusActive;
    if (status === 'expired' || status === 'suspended') return styles.statusExpired;
    return styles.statusFree;
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={`container ${styles.headerInner}`}>
          <BrandLogo href="/super-admin" size="sm" />
          <div className={styles.headerRight}>
            <span className={styles.adminPill}>
              <ShieldAlert size={14} />
              <span>Super Admin • {adminEmail}</span>
            </span>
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
        </div>
      </header>

      <main className={`container ${styles.main}`}>
        <div className={styles.titleRow}>
          <div>
            <h1 className={styles.title}>Registered Gyms Console</h1>
            <p className={styles.subtitle}>
              Manage gym owner profiles and subscription status. User IDs are read-only.
            </p>
          </div>
          <div className={styles.privacyNotice}>
            <Lock size={15} />
            <span>
              Privacy Mode: Individual member details, phones &amp; gym revenue are strictly hidden
            </span>
          </div>
        </div>

        <div className={styles.statsGrid}>
          <div className={`card ${styles.statCard}`}>
            <div className={styles.statLabel}>Registered Gyms</div>
            <div className={styles.statValue}>{gyms.length}</div>
          </div>
          <div className={`card ${styles.statCard}`}>
            <div className={styles.statLabel}>Active Pro Subscriptions</div>
            <div className={styles.statValue} style={{ color: 'var(--accent-whatsapp)' }}>
              {activePaidCount}
            </div>
          </div>
          <div className={`card ${styles.statCard}`}>
            <div className={styles.statLabel}>Total Members (Count Only)</div>
            <div className={styles.statValue} style={{ color: 'var(--accent-orange)' }}>
              {totalMembersAcrossPlatform}
            </div>
          </div>
        </div>

        <div className={styles.searchBar}>
          <Search size={16} className={styles.searchIcon} />
          <input
            type="text"
            className={`inputField ${styles.searchInput}`}
            placeholder="Search by gym name, owner, email, phone, or User ID..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className={styles.gymList}>
          {filteredGyms.map((gym) => (
            <article key={gym.id} className={`card ${styles.gymCard}`}>
              <div className={styles.gymTop}>
                <div>
                  <h2 className={styles.gymName}>{gym.gym_name}</h2>
                  <p className={styles.ownerSub}>Owner: {gym.owner_name}</p>
                </div>
                <span className={`${styles.statusBadge} ${getStatusClass(gym.subscription_status)}`}>
                  {gym.subscription_status}
                </span>
              </div>

              <div className={styles.idBox}>
                <span>Read-only User ID</span>
                <span className={`mono ${styles.idValue}`}>{gym.id}</span>
              </div>

              <div className={styles.metaGrid}>
                <div className={styles.metaItem}>
                  <span className={styles.metaLabel}>Owner WhatsApp</span>
                  <span className={`mono ${styles.metaValue}`}>+91 {gym.whatsapp_number}</span>
                </div>
                <div className={styles.metaItem}>
                  <span className={styles.metaLabel}>Email ID</span>
                  <span className={styles.metaValue}>{gym.email}</span>
                </div>
                <div className={styles.metaItem}>
                  <span className={styles.metaLabel}>Plan Expiry Date</span>
                  <span className={styles.metaValue}>
                    {gym.plan_expiry_date ? formatReadableDate(gym.plan_expiry_date) : 'Free Tier'}
                  </span>
                </div>
                <div className={styles.metaItem}>
                  <span className={styles.metaLabel}>Registered On</span>
                  <span className={styles.metaValue}>{formatReadableDate(gym.created_at)}</span>
                </div>
              </div>

              <div className={styles.addressBox}>
                <strong style={{ color: '#E4E4E7' }}>Address:</strong> {gym.full_address}
              </div>

              <div className={styles.cardFooter}>
                <span className={styles.countPill}>
                  <Users size={16} />
                  <span>Total Members: {gym.total_member_count}</span>
                </span>
                <button
                  type="button"
                  onClick={() => openEditModal(gym)}
                  className="btnSecondary"
                >
                  <Edit3 size={15} />
                  <span>Edit Details</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      </main>

      {editingGym && (
        <div className={styles.modalBackdrop} role="dialog" aria-modal="true">
          <div className={`card ${styles.modalCard}`}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>Edit Gym Owner Details</h2>
              <button
                type="button"
                onClick={() => setEditingGym(null)}
                className="btnSecondary"
                style={{ padding: '6px 10px' }}
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>

            {error && (
              <div className="errorAlert" style={{ marginBottom: 14 }}>
                {error}
              </div>
            )}

            <form onSubmit={handleSave} className={styles.form}>
              <div>
                <label className="fieldLabel">User ID (Read-Only / Uneditable)</label>
                <input
                  type="text"
                  readOnly
                  disabled
                  className="inputField mono"
                  value={editingGym.id}
                  style={{ opacity: 0.7, cursor: 'not-allowed' }}
                />
              </div>

              <div className={styles.twoCol}>
                <div>
                  <label className="fieldLabel">Gym Name</label>
                  <input
                    type="text"
                    required
                    className="inputField"
                    value={gymName}
                    onChange={(e) => setGymName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="fieldLabel">Owner Name</label>
                  <input
                    type="text"
                    required
                    className="inputField"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                  />
                </div>
              </div>

              <div className={styles.twoCol}>
                <div>
                  <label className="fieldLabel">Owner WhatsApp (10 digits)</label>
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    className="inputField mono"
                    value={whatsappNumber}
                    onChange={(e) =>
                      setWhatsappNumber(e.target.value.replace(/\D/g, '').slice(0, 10))
                    }
                  />
                </div>
                <div>
                  <label className="fieldLabel">Email ID</label>
                  <input
                    type="email"
                    required
                    className="inputField"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label className="fieldLabel">Full Address</label>
                <textarea
                  rows={2}
                  required
                  className="textareaField"
                  value={fullAddress}
                  onChange={(e) => setFullAddress(e.target.value)}
                />
              </div>

              <div className={styles.twoCol}>
                <div>
                  <label className="fieldLabel">Subscription Status</label>
                  <select
                    className="selectField"
                    value={subscriptionStatus}
                    onChange={(e) =>
                      setSubscriptionStatus(e.target.value as SubscriptionStatus)
                    }
                  >
                    <option value="free">free</option>
                    <option value="active">active</option>
                    <option value="expired">expired</option>
                    <option value="suspended">suspended</option>
                  </select>
                </div>
                <div>
                  <label className="fieldLabel">Plan Expiry Date</label>
                  <input
                    type="date"
                    className="inputField"
                    value={planExpiryDate}
                    onChange={(e) => setPlanExpiryDate(e.target.value)}
                  />
                  <div className={styles.quickRow}>
                    <button
                      type="button"
                      className={styles.quickBtn}
                      onClick={() => {
                        setSubscriptionStatus('active');
                        setPlanExpiryDate(format(addDays(new Date(), 30), 'yyyy-MM-dd'));
                      }}
                    >
                      +30 Days Active
                    </button>
                    <button
                      type="button"
                      className={styles.quickBtn}
                      onClick={() => setPlanExpiryDate('')}
                    >
                      Clear Date
                    </button>
                  </div>
                </div>
              </div>

              <div className={styles.modalActions}>
                <button
                  type="button"
                  onClick={() => setEditingGym(null)}
                  className="btnSecondary"
                >
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btnPrimary">
                  {saving ? 'Saving...' : 'Save Owner Details'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
