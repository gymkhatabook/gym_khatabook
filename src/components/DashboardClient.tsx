'use client';

import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Archive,
  ArchiveRestore,
  CalendarClock,
  CheckCircle2,
  ClockAlert,
  Edit3,
  IndianRupee,
  Loader2,
  LogOut,
  Menu,
  MessageCircle,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Search,
  Sparkles,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { RazorpayPaywallModal } from '@/components/RazorpayPaywallModal';
import {
  FREE_MEMBER_LIMIT,
  buildWhatsAppReminderUrl,
  calculateMemberExpiry,
  formatINR,
  formatReadableDate,
  getDaysUntilExpiryFromIso,
  hasActiveProSubscription,
  isValidIndianPhone,
  normalizeIndianPhone,
} from '@/lib/utils/gym';
import type { Gym, Member, MemberPayment } from '@/types/database';
import styles from '@/app/dashboard/dashboard.module.css';

type FilterTab = 'all' | 'active' | 'expiring' | 'expired' | 'deactivated' | 'archived';
type PlanPreset = '1' | '3' | '6' | '12' | 'custom';
type PaymentSlice = Pick<MemberPayment, 'id' | 'amount' | 'paid_at'>;

interface DashboardClientProps {
  initialGym: Gym;
  initialMembers: Member[];
  initialMonthlyPayments: PaymentSlice[];
  initialNowMs: number;
  initialTodayIso: string;
}

export function DashboardClient({
  initialGym,
  initialMembers,
  initialMonthlyPayments,
  initialNowMs,
  initialTodayIso,
}: DashboardClientProps) {
  const router = useRouter();
  const [gym, setGym] = useState<Gym>(initialGym);
  const [members, setMembers] = useState<Member[]>(initialMembers);
  const [monthlyPayments, setMonthlyPayments] =
    useState<PaymentSlice[]>(initialMonthlyPayments);

  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearch = useDeferredValue(searchQuery);
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [actionError, setActionError] = useState<string | null>(null);

  // Modals
  const [showMenuModal, setShowMenuModal] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [renewMember, setRenewMember] = useState<Member | null>(null);
  const [editMember, setEditMember] = useState<Member | null>(null);
  const [showPaywall, setShowPaywall] = useState(false);

  // Gym Profile Form (inside Hamburger Modal)
  const [profileGymName, setProfileGymName] = useState(initialGym.gym_name);
  const [profileOwnerName, setProfileOwnerName] = useState(initialGym.owner_name);
  const [profileWhatsapp, setProfileWhatsapp] = useState(initialGym.whatsapp_number);
  const [profileAddress, setProfileAddress] = useState(initialGym.full_address);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const [nowMs, setNowMs] = useState(initialNowMs);
  const [todayIso] = useState(initialTodayIso);

  // Add Member Form
  const [addName, setAddName] = useState('');
  const [addWhatsapp, setAddWhatsapp] = useState('');
  const [addAddress, setAddAddress] = useState('');
  const [addStartDate, setAddStartDate] = useState(initialTodayIso);
  const [addPreset, setAddPreset] = useState<PlanPreset>('1');
  const [addCustomMonths, setAddCustomMonths] = useState('2');
  const [addAmountPaid, setAddAmountPaid] = useState('');
  const [addRenewalAmount, setAddRenewalAmount] = useState('');

  // Renew Member Form
  const [renewStartDate, setRenewStartDate] = useState(initialTodayIso);
  const [renewPreset, setRenewPreset] = useState<PlanPreset>('1');
  const [renewCustomMonths, setRenewCustomMonths] = useState('2');
  const [renewAmountPaid, setRenewAmountPaid] = useState('');
  const [renewNextAmount, setRenewNextAmount] = useState('');

  // Edit Member Form
  const [editName, setEditName] = useState('');
  const [editWhatsapp, setEditWhatsapp] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editRenewalAmount, setEditRenewalAmount] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const isPro = hasActiveProSubscription(gym, nowMs);
  const freeRemaining = Math.max(0, FREE_MEMBER_LIMIT - members.length);

  // Lock background page scroll whenever hamburger modal or any modal is open
  useEffect(() => {
    const anyModalOpen =
      showMenuModal || showAddModal || Boolean(renewMember) || Boolean(editMember) || showPaywall;
    if (!anyModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [showMenuModal, showAddModal, renewMember, editMember, showPaywall]);

  // Compute exact 4 dashboard metrics
  const metrics = useMemo(() => {
    let activeCount = 0;
    let expiringCount = 0;
    let expiredCount = 0;

    for (const m of members) {
      if (m.is_archived) continue;
      const daysLeft = getDaysUntilExpiryFromIso(m.expiry_date, todayIso);
      if (m.is_active && daysLeft >= 0) {
        activeCount += 1;
        if (daysLeft <= 5) {
          expiringCount += 1;
        }
      } else if (m.is_active && daysLeft < 0) {
        expiredCount += 1;
      }
    }

    const monthlyRevenue = monthlyPayments.reduce(
      (sum, p) => sum + Number(p.amount || 0),
      0
    );

    return {
      monthlyRevenue,
      activeCount,
      expiringCount,
      expiredCount,
    };
  }, [members, monthlyPayments, todayIso]);

  // 5-Day Expiring List (active, non-archived, 0 <= daysLeft <= 5)
  const expiringMembers = useMemo(() => {
    return members
      .filter((m) => {
        if (m.is_archived || !m.is_active) return false;
        const daysLeft = getDaysUntilExpiryFromIso(m.expiry_date, todayIso);
        return daysLeft >= 0 && daysLeft <= 5;
      })
      .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));
  }, [members, todayIso]);

  // Filtered Members Directory (permanent history search using deferred value)
  const filteredMembers = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();

    return members.filter((m) => {
      const daysLeft = getDaysUntilExpiryFromIso(m.expiry_date, todayIso);

      if (activeTab === 'archived') {
        if (!m.is_archived) return false;
      } else if (activeTab === 'all') {
        if (m.is_archived && !q) return false;
      } else if (activeTab === 'active') {
        if (m.is_archived || !m.is_active || daysLeft < 0) return false;
      } else if (activeTab === 'expiring') {
        if (m.is_archived || !m.is_active || daysLeft < 0 || daysLeft > 5) return false;
      } else if (activeTab === 'expired') {
        if (m.is_archived || !m.is_active || daysLeft >= 0) return false;
      } else if (activeTab === 'deactivated') {
        if (m.is_archived || m.is_active) return false;
      }

      if (!q) return true;
      return m.name.toLowerCase().includes(q) || m.whatsapp_number.includes(q);
    });
  }, [members, deferredSearch, activeTab, todayIso]);

  function resolvePlanMonths(preset: PlanPreset, customVal: string): number {
    if (preset === 'custom') {
      const parsed = parseInt(customVal, 10);
      return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
    }
    return parseInt(preset, 10);
  }

  const addCalculatedExpiry = useMemo(() => {
    try {
      const months = resolvePlanMonths(addPreset, addCustomMonths);
      return calculateMemberExpiry(addStartDate, months);
    } catch {
      return '';
    }
  }, [addStartDate, addPreset, addCustomMonths]);

  const renewCalculatedExpiry = useMemo(() => {
    try {
      const months = resolvePlanMonths(renewPreset, renewCustomMonths);
      return calculateMemberExpiry(renewStartDate, months);
    } catch {
      return '';
    }
  }, [renewStartDate, renewPreset, renewCustomMonths]);

  function openMenuModal() {
    setProfileGymName(gym.gym_name);
    setProfileOwnerName(gym.owner_name);
    setProfileWhatsapp(gym.whatsapp_number);
    setProfileAddress(gym.full_address);
    setIsEditingProfile(false);
    setProfileError(null);
    setProfileSuccess(null);
    setShowMenuModal(true);
  }

  async function handleSaveGymProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!isEditingProfile) return;
    setProfileError(null);
    setProfileSuccess(null);

    const cleanPhone = normalizeIndianPhone(profileWhatsapp);
    if (!isValidIndianPhone(cleanPhone)) {
      setProfileError('Please enter a valid 10-digit Indian WhatsApp number.');
      return;
    }

    setSavingProfile(true);
    try {
      const res = await fetch('/api/gym/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gym_name: profileGymName.trim(),
          owner_name: profileOwnerName.trim(),
          whatsapp_number: cleanPhone,
          full_address: profileAddress.trim(),
        }),
      });

      const json = (await res.json()) as { gym?: Gym; error?: string };
      if (!res.ok || !json.gym) {
        setProfileError(json.error ?? 'Failed to save gym details.');
        setSavingProfile(false);
        return;
      }

      setGym(json.gym);
      setIsEditingProfile(false);
      setProfileSuccess('Gym details saved successfully!');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to save gym details.');
    } finally {
      setSavingProfile(false);
    }
  }

  function handleOpenAddMember() {
    setFormError(null);
    if (!isPro && members.length >= FREE_MEMBER_LIMIT) {
      setShowPaywall(true);
      return;
    }
    setAddName('');
    setAddWhatsapp('');
    setAddAddress('');
    setAddStartDate(todayIso);
    setAddPreset('1');
    setAddCustomMonths('2');
    setAddAmountPaid('');
    setAddRenewalAmount('');
    setShowAddModal(true);
  }

  async function handleAddMemberSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (!isPro && members.length >= FREE_MEMBER_LIMIT) {
      setShowAddModal(false);
      setShowPaywall(true);
      return;
    }

    const cleanPhone = normalizeIndianPhone(addWhatsapp);
    if (!isValidIndianPhone(cleanPhone)) {
      setFormError('Please enter a valid 10-digit Indian WhatsApp number.');
      return;
    }

    const planMonths = resolvePlanMonths(addPreset, addCustomMonths);
    if (!Number.isInteger(planMonths) || planMonths < 1 || planMonths > 120) {
      setFormError('Plan duration must be between 1 and 120 months.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: addName.trim(),
          whatsapp_number: cleanPhone,
          address: addAddress.trim(),
          start_date: addStartDate,
          plan_months: planMonths,
          amount_paid: Number(addAmountPaid || 0),
          renewal_amount: Number(addRenewalAmount || 0),
        }),
      });

      const json = (await res.json()) as {
        member?: Member;
        payment?: MemberPayment | null;
        code?: string;
        error?: string;
      };

      if (res.status === 402) {
        setShowAddModal(false);
        if (json.code === 'SUBSCRIPTION_EXPIRED') {
          router.push('/subscription-expired');
          return;
        }
        setShowPaywall(true);
        return;
      }

      if (!res.ok || !json.member) {
        setFormError(json.error ?? 'Failed to add member.');
        setSubmitting(false);
        return;
      }

      setMembers((prev) => [json.member!, ...prev]);
      if (json.payment) {
        setMonthlyPayments((prev) => [json.payment!, ...prev]);
      }
      setShowAddModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to add member.');
    } finally {
      setSubmitting(false);
    }
  }

  // Optimistic 1-click WhatsApp reminder -> immediate "Sent ✓"
  async function handleSendWhatsAppReminder(member: Member) {
    setActionError(null);
    const daysLeft = getDaysUntilExpiryFromIso(member.expiry_date, todayIso);
    const url = buildWhatsAppReminderUrl({
      memberName: member.name,
      daysLeft,
      gymName: gym.gym_name,
      renewalAmount: Number(member.renewal_amount || 0),
      whatsappNumber: member.whatsapp_number,
    });

    window.open(url, '_blank', 'noopener,noreferrer');

    const prevSentAt = member.last_reminder_sent_at;
    const optimisticTimestamp = new Date().toISOString();

    setMembers((prev) =>
      prev.map((m) =>
        m.id === member.id ? { ...m, last_reminder_sent_at: optimisticTimestamp } : m
      )
    );

    try {
      const res = await fetch(`/api/members/${member.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'mark_reminder_sent' }),
      });
      const json = (await res.json()) as { member?: Member };
      if (!res.ok || !json.member) {
        setMembers((prev) =>
          prev.map((m) =>
            m.id === member.id ? { ...m, last_reminder_sent_at: prevSentAt } : m
          )
        );
        return;
      }
      setMembers((prev) =>
        prev.map((m) => (m.id === json.member!.id ? json.member! : m))
      );
    } catch {
      setMembers((prev) =>
        prev.map((m) =>
          m.id === member.id ? { ...m, last_reminder_sent_at: prevSentAt } : m
        )
      );
    }
  }

  // Optimistic Deactivate / Activate / Archive / Unarchive
  async function handleMemberStatusAction(
    member: Member,
    action: 'deactivate' | 'activate' | 'archive' | 'unarchive'
  ) {
    setActionError(null);
    const prevSnapshot = member;
    const nowIso = new Date().toISOString();

    const optimisticPatch: Partial<Member> =
      action === 'deactivate'
        ? { is_active: false }
        : action === 'activate'
        ? { is_active: true, is_archived: false, archived_at: null }
        : action === 'archive'
        ? { is_archived: true, is_active: false, archived_at: nowIso }
        : { is_archived: false, archived_at: null, is_active: true };

    setMembers((prev) =>
      prev.map((m) => (m.id === member.id ? { ...m, ...optimisticPatch } : m))
    );

    try {
      const res = await fetch(`/api/members/${member.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const json = (await res.json()) as {
        member?: Member;
        code?: string;
        error?: string;
      };

      if (res.status === 402 && json.code === 'SUBSCRIPTION_EXPIRED') {
        router.push('/subscription-expired');
        return;
      }
      if (!res.ok || !json.member) {
        setMembers((prev) =>
          prev.map((m) => (m.id === prevSnapshot.id ? prevSnapshot : m))
        );
        setActionError(json.error ?? 'Could not update member status.');
        return;
      }
      setMembers((prev) =>
        prev.map((m) => (m.id === json.member!.id ? json.member! : m))
      );
    } catch {
      setMembers((prev) =>
        prev.map((m) => (m.id === prevSnapshot.id ? prevSnapshot : m))
      );
      setActionError('Network error while updating member status.');
    }
  }

  function openRenewModal(member: Member) {
    setFormError(null);
    setRenewMember(member);
    setRenewStartDate(todayIso);
    setRenewPreset('1');
    setRenewCustomMonths('2');
    setRenewAmountPaid(String(member.renewal_amount || ''));
    setRenewNextAmount(String(member.renewal_amount || ''));
  }

  async function handleRenewSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!renewMember) return;
    setFormError(null);
    setSubmitting(true);

    try {
      const planMonths = resolvePlanMonths(renewPreset, renewCustomMonths);
      const res = await fetch(`/api/members/${renewMember.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'renew',
          start_date: renewStartDate,
          plan_months: planMonths,
          amount_paid: Number(renewAmountPaid || 0),
          renewal_amount: Number(renewNextAmount || 0),
        }),
      });

      const json = (await res.json()) as {
        member?: Member;
        payment?: MemberPayment | null;
        code?: string;
        error?: string;
      };

      if (res.status === 402 && json.code === 'SUBSCRIPTION_EXPIRED') {
        router.push('/subscription-expired');
        return;
      }

      if (!res.ok || !json.member) {
        setFormError(json.error ?? 'Failed to renew membership.');
        setSubmitting(false);
        return;
      }

      setMembers((prev) =>
        prev.map((m) => (m.id === json.member!.id ? json.member! : m))
      );
      if (json.payment) {
        setMonthlyPayments((prev) => [json.payment!, ...prev]);
      }
      setRenewMember(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to renew membership.');
    } finally {
      setSubmitting(false);
    }
  }

  function openEditModal(member: Member) {
    setFormError(null);
    setEditMember(member);
    setEditName(member.name);
    setEditWhatsapp(member.whatsapp_number);
    setEditAddress(member.address);
    setEditRenewalAmount(String(member.renewal_amount));
  }

  async function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editMember) return;
    setFormError(null);

    const cleanPhone = normalizeIndianPhone(editWhatsapp);
    if (!isValidIndianPhone(cleanPhone)) {
      setFormError('Please enter a valid 10-digit Indian WhatsApp number.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/members/${editMember.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'edit',
          name: editName.trim(),
          whatsapp_number: cleanPhone,
          address: editAddress.trim(),
          renewal_amount: Number(editRenewalAmount || 0),
        }),
      });
      const json = (await res.json()) as { member?: Member; error?: string };
      if (!res.ok || !json.member) {
        setFormError(json.error ?? 'Unable to save member changes.');
        setSubmitting(false);
        return;
      }

      setMembers((prev) =>
        prev.map((m) => (m.id === json.member!.id ? json.member! : m))
      );
      setEditMember(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save changes.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      router.push('/auth?tab=login');
    } catch {
      setSigningOut(false);
      setProfileError('Unable to sign out right now. Please try again.');
    }
  }

  function renderMemberStatusBadge(member: Member) {
    if (member.is_archived) {
      return <span className={`${styles.statusPill} ${styles.pillMuted}`}>Archived</span>;
    }
    if (!member.is_active) {
      return <span className={`${styles.statusPill} ${styles.pillMuted}`}>Deactivated</span>;
    }
    const daysLeft = getDaysUntilExpiryFromIso(member.expiry_date, todayIso);
    if (daysLeft < 0) {
      return (
        <span className={`${styles.statusPill} ${styles.pillExpired}`}>
          Expired ({Math.abs(daysLeft)}d ago)
        </span>
      );
    }
    if (daysLeft <= 5) {
      return (
        <span className={`${styles.statusPill} ${styles.pillExpiring}`}>
          {daysLeft === 0 ? 'Expires Today' : `Expires in ${daysLeft}d`}
        </span>
      );
    }
    return <span className={`${styles.statusPill} ${styles.pillActive}`}>Active</span>;
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={`container ${styles.headerInner}`}>
          <div className={styles.headerLeft}>
            <BrandLogo href="/dashboard" size="sm" />
            <div className={styles.gymBadge}>
              <span className={styles.gymTitle}>{gym.gym_name}</span>
              <span className={styles.gymSub}>Owner: {gym.owner_name}</span>
            </div>
          </div>

          <div className={styles.headerRight}>
            {isPro ? (
              <span className={styles.planPillPro}>
                <Sparkles size={13} />
                <span>
                  Pro Active • Till {formatReadableDate(gym.plan_expiry_date)}
                </span>
              </span>
            ) : (
              <span className={styles.planPillFree}>
                <Sparkles size={13} />
                <span>Welcome</span>
              </span>
            )}

            <button
              type="button"
              onClick={openMenuModal}
              className={styles.menuBtn}
              aria-label="Open Gym Account Menu"
            >
              <Menu size={20} />
            </button>
          </div>
        </div>
      </header>

      <main className={`container ${styles.main}`}>
        {/* Top Action Bar */}
        <div className={styles.topBarRow}>
          <div>
            <h1 className={styles.pageHeading}>{gym.gym_name}</h1>
            <p className={styles.pageSub}>
              {isPro
                ? 'Unlimited members & 1-click WhatsApp reminders unlocked.'
                : `${freeRemaining} free member slot${freeRemaining === 1 ? '' : 's'} remaining before ₹199 Pro upgrade.`}
            </p>
          </div>
          <button type="button" onClick={handleOpenAddMember} className="btnPrimary">
            <UserPlus size={18} />
            <span>Add Member</span>
          </button>
        </div>

        {actionError && <div className="errorAlert">{actionError}</div>}

        {/* Top 4 Metric Cards */}
        <section className={styles.metricsGrid} aria-label="Gym performance metrics">
          <div className={`card ${styles.metricCard}`}>
            <div className={styles.metricTop}>
              <span className={styles.metricLabel}>Monthly Revenue (₹)</span>
              <span className={`${styles.metricIcon} ${styles.metricIconGreen}`}>
                <IndianRupee size={17} />
              </span>
            </div>
            <div className={styles.metricValue}>{formatINR(metrics.monthlyRevenue)}</div>
            <span className={styles.metricHint}>Collected in current calendar month</span>
          </div>

          <div className={`card ${styles.metricCard}`}>
            <div className={styles.metricTop}>
              <span className={styles.metricLabel}>Active Members</span>
              <span className={`${styles.metricIcon} ${styles.metricIconGreen}`}>
                <Users size={17} />
              </span>
            </div>
            <div className={styles.metricValue}>{metrics.activeCount}</div>
            <span className={styles.metricHint}>Currently active &amp; valid plans</span>
          </div>

          <div className={`card ${styles.metricCard}`}>
            <div className={styles.metricTop}>
              <span className={styles.metricLabel}>Expiring in 5 Days</span>
              <span className={styles.metricIcon}>
                <CalendarClock size={17} />
              </span>
            </div>
            <div
              className={styles.metricValue}
              style={{ color: metrics.expiringCount > 0 ? 'var(--accent-orange)' : undefined }}
            >
              {metrics.expiringCount}
            </div>
            <span className={styles.metricHint}>Due today or within 5 days</span>
          </div>

          <div className={`card ${styles.metricCard}`}>
            <div className={styles.metricTop}>
              <span className={styles.metricLabel}>Expired Members</span>
              <span className={`${styles.metricIcon} ${styles.metricIconRed}`}>
                <ClockAlert size={17} />
              </span>
            </div>
            <div className={styles.metricValue}>{metrics.expiredCount}</div>
            <span className={styles.metricHint}>Search anytime to renew</span>
          </div>
        </section>

        {/* 5-Day Expiring List & 1-Click WhatsApp Reminder */}
        <section className={`card ${styles.sectionCard}`}>
          <div className={styles.sectionHeader}>
            <div className={styles.sectionTitleWrap}>
              <MessageCircle size={20} style={{ color: 'var(--accent-whatsapp)' }} />
              <h2 className={styles.sectionTitle}>Expiring in 5 Days — WhatsApp Reminders</h2>
              <span className={styles.countBadge}>{expiringMembers.length}</span>
            </div>
            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              1-click personal WhatsApp message per member
            </span>
          </div>

          {expiringMembers.length === 0 ? (
            <div className={styles.emptyState}>
              No active members expiring in the next 5 days. You are all caught up!
            </div>
          ) : (
            <div className={styles.expiringList}>
              {expiringMembers.map((member) => {
                const daysLeft = getDaysUntilExpiryFromIso(member.expiry_date, todayIso);
                const sent = Boolean(member.last_reminder_sent_at);
                return (
                  <div key={member.id} className={styles.expiringItem}>
                    <div className={styles.expiringInfo}>
                      <span className={styles.expiringName}>{member.name}</span>
                      <span className={styles.expiringMeta}>
                        <span className={styles.expiringUrgent}>
                          {daysLeft === 0
                            ? 'Expires today'
                            : `Expires in ${daysLeft} day${daysLeft === 1 ? '' : 's'}`}
                        </span>{' '}
                        ({formatReadableDate(member.expiry_date)}) • Renewal:{' '}
                        <strong>{formatINR(Number(member.renewal_amount))}</strong>
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSendWhatsAppReminder(member)}
                      className={sent ? 'btnWhatsAppSent' : 'btnWhatsApp'}
                    >
                      {sent ? (
                        <>
                          <CheckCircle2 size={15} />
                          <span>Sent ✓</span>
                        </>
                      ) : (
                        <>
                          <MessageCircle size={15} />
                          <span>Send Reminder</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Permanent Member History & Search */}
        <section className={`card ${styles.sectionCard}`}>
          <div className={styles.sectionHeader}>
            <div className={styles.sectionTitleWrap}>
              <Users size={20} style={{ color: 'var(--accent-orange)' }} />
              <h2 className={styles.sectionTitle}>Member Khata &amp; Permanent History</h2>
              <span className={styles.countBadge}>{members.length} total</span>
            </div>
          </div>

          <div className={styles.toolbar}>
            <div className={styles.searchWrap}>
              <Search size={16} className={styles.searchIcon} />
              <input
                type="text"
                className={`inputField ${styles.searchInput}`}
                placeholder="Search by Member Name or 10-digit WhatsApp number..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className={styles.filterTabs} role="tablist" aria-label="Filter members">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'active', label: 'Active' },
                  { id: 'expiring', label: 'Expiring (5d)' },
                  { id: 'expired', label: 'Expired' },
                  { id: 'deactivated', label: 'Deactivated' },
                  { id: 'archived', label: 'Archived' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`${styles.filterTab} ${
                    activeTab === tab.id ? styles.filterTabActive : ''
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredMembers.length === 0 ? (
            <div className={styles.emptyState}>
              {members.length === 0
                ? 'No members added yet. Click "Add Member" to add your first member!'
                : 'No matching members found for this search or filter.'}
            </div>
          ) : (
            <div className={styles.membersGrid}>
              {filteredMembers.map((member) => {
                const daysLeft = getDaysUntilExpiryFromIso(member.expiry_date, todayIso);

                return (
                  <article key={member.id} className={styles.memberCard}>
                    <div className={styles.memberTop}>
                      <div>
                        <h3 className={styles.memberName}>{member.name}</h3>
                        <span className={`mono ${styles.memberPhone}`}>
                          +91 {member.whatsapp_number}
                        </span>
                      </div>
                      {renderMemberStatusBadge(member)}
                    </div>

                    <div className={styles.memberDetails}>
                      <div>
                        <span className={styles.detailLabel}>Start Date</span>
                        <span className={styles.detailValue}>
                          {formatReadableDate(member.start_date)}
                        </span>
                      </div>
                      <div>
                        <span className={styles.detailLabel}>
                          Expiry Date ({member.plan_months} mo)
                        </span>
                        <span className={styles.detailValue}>
                          {formatReadableDate(member.expiry_date)}
                        </span>
                      </div>
                      <div>
                        <span className={styles.detailLabel}>Last Paid</span>
                        <span className={styles.detailValue}>
                          {formatINR(Number(member.amount_paid))}
                        </span>
                      </div>
                      <div>
                        <span className={styles.detailLabel}>Next Renewal</span>
                        <span className={styles.detailValue}>
                          {formatINR(Number(member.renewal_amount))}
                        </span>
                      </div>
                    </div>

                    {member.address && (
                      <div className={styles.memberAddress} title={member.address}>
                        Address: {member.address}
                      </div>
                    )}

                    <div className={styles.memberActions}>
                      <button
                        type="button"
                        onClick={() => openRenewModal(member)}
                        className={`btnPrimary ${styles.smallBtn}`}
                      >
                        <RefreshCw size={13} />
                        <span>Renew Plan</span>
                      </button>

                      {member.is_active && !member.is_archived && daysLeft >= 0 && daysLeft <= 5 && (
                        <button
                          type="button"
                          onClick={() => handleSendWhatsAppReminder(member)}
                          className={`${
                            member.last_reminder_sent_at ? 'btnWhatsAppSent' : 'btnWhatsApp'
                          } ${styles.smallBtn}`}
                        >
                          <MessageCircle size={13} />
                          <span>
                            {member.last_reminder_sent_at ? 'Sent ✓' : 'Send Reminder'}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => openEditModal(member)}
                        className={`btnSecondary ${styles.smallBtn}`}
                      >
                        <Edit3 size={13} />
                        <span>Edit</span>
                      </button>

                      {!member.is_archived && (
                        <button
                          type="button"
                          onClick={() =>
                            handleMemberStatusAction(
                              member,
                              member.is_active ? 'deactivate' : 'activate'
                            )
                          }
                          className={`btnSecondary ${styles.smallBtn}`}
                        >
                          {member.is_active ? (
                            <>
                              <PauseCircle size={13} />
                              <span>Deactivate</span>
                            </>
                          ) : (
                            <>
                              <PlayCircle size={13} />
                              <span>Activate</span>
                            </>
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          handleMemberStatusAction(
                            member,
                            member.is_archived ? 'unarchive' : 'archive'
                          )
                        }
                        className={
                          member.is_archived
                            ? `btnSecondary ${styles.smallBtn}`
                            : styles.dangerTextBtn
                        }
                      >
                        {member.is_archived ? (
                          <>
                            <ArchiveRestore size={13} />
                            <span>Restore</span>
                          </>
                        ) : (
                          <>
                            <Archive size={13} />
                            <span>Archive</span>
                          </>
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Hamburger Account & Settings Modal */}
      {showMenuModal && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-label="Gym Account & Subscription Settings"
          onClick={() => {
            if (!savingProfile && !signingOut) setShowMenuModal(false);
          }}
        >
          <div
            className={`card ${styles.modalCard}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>Gym Account &amp; Plan</h2>
              <button
                type="button"
                disabled={savingProfile || signingOut}
                onClick={() => setShowMenuModal(false)}
                className="btnSecondary"
                style={{ padding: '6px 10px' }}
                aria-label="Close menu"
              >
                <X size={16} />
              </button>
            </div>

            {/* 1. Gym Registration Details (locked by default; Email ID permanently locked) */}
            <div className={styles.menuSectionTitle}>Gym Registration Details</div>

            {profileError && (
              <div className="errorAlert" style={{ marginBottom: 12 }}>
                {profileError}
              </div>
            )}
            {profileSuccess && (
              <div className="successAlert" style={{ marginBottom: 12 }}>
                {profileSuccess}
              </div>
            )}

            <form onSubmit={handleSaveGymProfile} className={styles.form}>
              <div className={styles.twoCol}>
                <div>
                  <label className="fieldLabel">Gym Name *</label>
                  <input
                    type="text"
                    required
                    readOnly={!isEditingProfile}
                    disabled={!isEditingProfile}
                    className={`inputField ${!isEditingProfile ? styles.lockedField : ''}`}
                    value={profileGymName}
                    onChange={(e) => setProfileGymName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="fieldLabel">Owner Name *</label>
                  <input
                    type="text"
                    required
                    readOnly={!isEditingProfile}
                    disabled={!isEditingProfile}
                    className={`inputField ${!isEditingProfile ? styles.lockedField : ''}`}
                    value={profileOwnerName}
                    onChange={(e) => setProfileOwnerName(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label className="fieldLabel">Owner WhatsApp Number *</label>
                <div
                  className={`${styles.phoneWrap} ${
                    !isEditingProfile ? styles.lockedField : ''
                  }`}
                >
                  <span className={styles.phonePrefix}>+91</span>
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    readOnly={!isEditingProfile}
                    disabled={!isEditingProfile}
                    className={styles.phoneInput}
                    value={profileWhatsapp}
                    onChange={(e) =>
                      setProfileWhatsapp(e.target.value.replace(/\D/g, '').slice(0, 10))
                    }
                  />
                </div>
              </div>

              <div>
                <label className="fieldLabel">Full Address with Pincode *</label>
                <textarea
                  rows={2}
                  required
                  readOnly={!isEditingProfile}
                  disabled={!isEditingProfile}
                  className={`textareaField ${!isEditingProfile ? styles.lockedField : ''}`}
                  value={profileAddress}
                  onChange={(e) => setProfileAddress(e.target.value)}
                />
              </div>

              <div>
                <label className="fieldLabel">Email ID (Locked)</label>
                <input
                  type="email"
                  readOnly
                  disabled
                  className={`inputField ${styles.lockedField}`}
                  value={gym.email}
                />
              </div>

              {/* 2. Edit | Save Button Row */}
              <div className={styles.profileActionRow}>
                <button
                  type="button"
                  disabled={isEditingProfile || savingProfile || signingOut}
                  onClick={() => {
                    setProfileError(null);
                    setProfileSuccess(null);
                    setIsEditingProfile(true);
                  }}
                  className="btnSecondary"
                >
                  <Edit3 size={15} />
                  <span>Edit</span>
                </button>
                <button
                  type="submit"
                  disabled={!isEditingProfile || savingProfile || signingOut}
                  className="btnPrimary"
                >
                  {savingProfile ? (
                    <>
                      <Loader2 size={16} />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Save</span>
                  )}
                </button>
              </div>
            </form>

            <div className={styles.menuDivider} />

            {/* 3. Subscription Status */}
            <div className={styles.menuSectionTitle}>Subscription Status</div>
            <div className={styles.menuSummaryBox}>
              <div className={styles.menuSummaryRow}>
                <span style={{ color: 'var(--text-muted)' }}>Current Plan</span>
                <strong>
                  {isPro
                    ? 'Pro Plan (Unlimited Members)'
                    : `Free Starter (${members.length}/${FREE_MEMBER_LIMIT} members)`}
                </strong>
              </div>
              <div className={styles.menuSummaryRow}>
                <span style={{ color: 'var(--text-muted)' }}>Plan Expiry Date</span>
                <strong>
                  {gym.plan_expiry_date
                    ? formatReadableDate(gym.plan_expiry_date)
                    : 'No expiry (Free up to 5 members)'}
                </strong>
              </div>
              {!isPro && (
                <button
                  type="button"
                  onClick={() => {
                    setShowMenuModal(false);
                    setShowPaywall(true);
                  }}
                  className="btnPrimary"
                  style={{ width: '100%', marginTop: 4 }}
                >
                  <Sparkles size={16} />
                  <span>Upgrade to Pro — ₹199 / 30 days</span>
                </button>
              )}
            </div>

            <div className={styles.menuDivider} />

            {/* 4. Sign Out at the very bottom */}
            <button
              type="button"
              disabled={signingOut || savingProfile}
              onClick={handleSignOut}
              className={`btnSecondary ${styles.signOutFullBtn}`}
            >
              {signingOut ? (
                <>
                  <Loader2 size={16} />
                  <span>Signing out...</span>
                </>
              ) : (
                <>
                  <LogOut size={16} />
                  <span>Sign Out</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Add Member Modal */}
      {showAddModal && (
        <div className={styles.modalBackdrop} role="dialog" aria-modal="true">
          <div className={`card ${styles.modalCard}`}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>Add New Member</h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="btnSecondary"
                style={{ padding: '6px 10px' }}
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>

            {formError && (
              <div className="errorAlert" style={{ marginBottom: 14 }}>
                {formError}
              </div>
            )}

            <form onSubmit={handleAddMemberSubmit} className={styles.form}>
              <div>
                <label className="fieldLabel">Member Name *</label>
                <input
                  type="text"
                  required
                  className="inputField"
                  placeholder="Rohan Sharma"
                  value={addName}
                  onChange={(e) => setAddName(e.target.value)}
                />
              </div>

              <div>
                <label className="fieldLabel">WhatsApp Number (10-digit Indian) *</label>
                <div className={styles.phoneWrap}>
                  <span className={styles.phonePrefix}>+91</span>
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    className={styles.phoneInput}
                    placeholder="9876543210"
                    value={addWhatsapp}
                    onChange={(e) =>
                      setAddWhatsapp(e.target.value.replace(/\D/g, '').slice(0, 10))
                    }
                  />
                </div>
              </div>

              <div>
                <label className="fieldLabel">Address</label>
                <input
                  type="text"
                  className="inputField"
                  placeholder="Sector 14, Near Bus Stand"
                  value={addAddress}
                  onChange={(e) => setAddAddress(e.target.value)}
                />
              </div>

              <div className={styles.twoCol}>
                <div>
                  <label className="fieldLabel">Starting Date *</label>
                  <input
                    type="date"
                    required
                    className="inputField"
                    value={addStartDate}
                    onChange={(e) => setAddStartDate(e.target.value)}
                  />
                </div>
                <div>
                  <label className="fieldLabel">Plan Duration *</label>
                  <select
                    className="selectField"
                    value={addPreset}
                    onChange={(e) => setAddPreset(e.target.value as PlanPreset)}
                  >
                    <option value="1">1 Month</option>
                    <option value="3">3 Months</option>
                    <option value="6">6 Months</option>
                    <option value="12">1 Year (12 Months)</option>
                    <option value="custom">Custom Months</option>
                  </select>
                </div>
              </div>

              {addPreset === 'custom' && (
                <div>
                  <label className="fieldLabel">Custom Duration (Months) *</label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    required
                    className="inputField"
                    value={addCustomMonths}
                    onChange={(e) => setAddCustomMonths(e.target.value)}
                  />
                </div>
              )}

              {addCalculatedExpiry && (
                <div className={styles.expiryPreview}>
                  <span>Exact Calendar Expiry Date:</span>
                  <strong>{formatReadableDate(addCalculatedExpiry)}</strong>
                </div>
              )}

              <div className={styles.twoCol}>
                <div>
                  <label className="fieldLabel">Amount Paid Now (₹) *</label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    required
                    className="inputField"
                    placeholder="1200"
                    value={addAmountPaid}
                    onChange={(e) => setAddAmountPaid(e.target.value)}
                  />
                </div>
                <div>
                  <label className="fieldLabel">Next Renewal Amount (₹) *</label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    required
                    className="inputField"
                    placeholder="1200"
                    value={addRenewalAmount}
                    onChange={(e) => setAddRenewalAmount(e.target.value)}
                  />
                </div>
              </div>

              <div className={styles.modalActions}>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="btnSecondary"
                >
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className="btnPrimary">
                  {submitting ? 'Adding...' : 'Save Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Renew Member Modal */}
      {renewMember && (
        <div className={styles.modalBackdrop} role="dialog" aria-modal="true">
          <div className={`card ${styles.modalCard}`}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>Renew Plan — {renewMember.name}</h2>
              <button
                type="button"
                onClick={() => setRenewMember(null)}
                className="btnSecondary"
                style={{ padding: '6px 10px' }}
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>

            {formError && (
              <div className="errorAlert" style={{ marginBottom: 14 }}>
                {formError}
              </div>
            )}

            <form onSubmit={handleRenewSubmit} className={styles.form}>
              <div className={styles.twoCol}>
                <div>
                  <label className="fieldLabel">Renewal Start Date *</label>
                  <input
                    type="date"
                    required
                    className="inputField"
                    value={renewStartDate}
                    onChange={(e) => setRenewStartDate(e.target.value)}
                  />
                </div>
                <div>
                  <label className="fieldLabel">Plan Duration *</label>
                  <select
                    className="selectField"
                    value={renewPreset}
                    onChange={(e) => setRenewPreset(e.target.value as PlanPreset)}
                  >
                    <option value="1">1 Month</option>
                    <option value="3">3 Months</option>
                    <option value="6">6 Months</option>
                    <option value="12">1 Year (12 Months)</option>
                    <option value="custom">Custom Months</option>
                  </select>
                </div>
              </div>

              {renewPreset === 'custom' && (
                <div>
                  <label className="fieldLabel">Custom Duration (Months) *</label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    required
                    className="inputField"
                    value={renewCustomMonths}
                    onChange={(e) => setRenewCustomMonths(e.target.value)}
                  />
                </div>
              )}

              {renewCalculatedExpiry && (
                <div className={styles.expiryPreview}>
                  <span>New Exact Expiry Date:</span>
                  <strong>{formatReadableDate(renewCalculatedExpiry)}</strong>
                </div>
              )}

              <div className={styles.twoCol}>
                <div>
                  <label className="fieldLabel">Amount Paid Now (₹) *</label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    required
                    className="inputField"
                    value={renewAmountPaid}
                    onChange={(e) => setRenewAmountPaid(e.target.value)}
                  />
                </div>
                <div>
                  <label className="fieldLabel">Next Renewal Amount (₹) *</label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    required
                    className="inputField"
                    value={renewNextAmount}
                    onChange={(e) => setRenewNextAmount(e.target.value)}
                  />
                </div>
              </div>

              <div className={styles.modalActions}>
                <button
                  type="button"
                  onClick={() => setRenewMember(null)}
                  className="btnSecondary"
                >
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className="btnPrimary">
                  {submitting ? 'Renewing...' : 'Confirm Renewal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Member Modal */}
      {editMember && (
        <div className={styles.modalBackdrop} role="dialog" aria-modal="true">
          <div className={`card ${styles.modalCard}`}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>Edit Member Details</h2>
              <button
                type="button"
                onClick={() => setEditMember(null)}
                className="btnSecondary"
                style={{ padding: '6px 10px' }}
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>

            {formError && (
              <div className="errorAlert" style={{ marginBottom: 14 }}>
                {formError}
              </div>
            )}

            <form onSubmit={handleEditSubmit} className={styles.form}>
              <div>
                <label className="fieldLabel">Member Name *</label>
                <input
                  type="text"
                  required
                  className="inputField"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                />
              </div>

              <div>
                <label className="fieldLabel">WhatsApp Number *</label>
                <div className={styles.phoneWrap}>
                  <span className={styles.phonePrefix}>+91</span>
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    className={styles.phoneInput}
                    value={editWhatsapp}
                    onChange={(e) =>
                      setEditWhatsapp(e.target.value.replace(/\D/g, '').slice(0, 10))
                    }
                  />
                </div>
              </div>

              <div>
                <label className="fieldLabel">Address</label>
                <input
                  type="text"
                  className="inputField"
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                />
              </div>

              <div>
                <label className="fieldLabel">Next Renewal Amount (₹)</label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  required
                  className="inputField"
                  value={editRenewalAmount}
                  onChange={(e) => setEditRenewalAmount(e.target.value)}
                />
              </div>

              <div className={styles.modalActions}>
                <button
                  type="button"
                  onClick={() => setEditMember(null)}
                  className="btnSecondary"
                >
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className="btnPrimary">
                  {submitting ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Hard Paywall Modal for 6th Member */}
      <RazorpayPaywallModal
        isOpen={showPaywall}
        onClose={() => setShowPaywall(false)}
        onSuccess={(updatedGym) => {
          setGym(updatedGym);
          setNowMs(Date.now());
          setShowPaywall(false);
        }}
        reason="free_limit"
      />
    </div>
  );
}
