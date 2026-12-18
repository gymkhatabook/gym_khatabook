'use client';

import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArchiveRestore,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Clock,
  ClockAlert,
  Dumbbell,
  Edit3,
  IndianRupee,
  Loader2,
  LogOut,
  Menu,
  MessageCircle,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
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
  resolveIsoDateOrToday,
} from '@/lib/utils/gym';
import type { Gym, GymShift, Member, MemberPayment, Trainer } from '@/types/database';
import styles from '@/app/dashboard/dashboard.module.css';

type DashboardTab = 'members' | 'trainers' | 'shifts' | 'reports';
type MemberFilterTab = 'all' | 'active' | 'expiring' | 'expired';
type PlanPreset = '1' | '3' | '6' | '12' | 'custom';
type PaymentSlice = Pick<
  MemberPayment,
  'id' | 'member_id' | 'amount' | 'plan_months' | 'payment_type' | 'paid_at'
>;

interface DashboardClientProps {
  initialGym: Gym;
  initialMembers: Member[];
  initialMonthlyPayments: PaymentSlice[];
  initialTrainers: Trainer[];
  initialShifts: GymShift[];
  initialNowMs: number;
  initialTodayIso: string;
}

export function DashboardClient({
  initialGym,
  initialMembers,
  initialMonthlyPayments,
  initialTrainers,
  initialShifts,
  initialNowMs,
  initialTodayIso,
}: DashboardClientProps) {
  const router = useRouter();
  const [gym, setGym] = useState<Gym>(initialGym);
  const [members, setMembers] = useState<Member[]>(initialMembers);
  const [monthlyPayments, setMonthlyPayments] =
    useState<PaymentSlice[]>(initialMonthlyPayments);
  const [trainers, setTrainers] = useState<Trainer[]>(initialTrainers);
  const [shifts, setShifts] = useState<GymShift[]>(initialShifts);

  const [mainTab, setMainTab] = useState<DashboardTab>('members');
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearch = useDeferredValue(searchQuery);
  const [memberFilterTab, setMemberFilterTab] = useState<MemberFilterTab>('all');
  const [actionError, setActionError] = useState<string | null>(null);

  // Modals
  const [showMenuModal, setShowMenuModal] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [renewMember, setRenewMember] = useState<Member | null>(null);
  const [editMember, setEditMember] = useState<Member | null>(null);
  const [deleteConfirmMember, setDeleteConfirmMember] = useState<Member | null>(null);
  const [deletingMember, setDeletingMember] = useState(false);
  const [showPaywall, setShowPaywall] = useState(false);

  // Trainer Modal
  const [showTrainerModal, setShowTrainerModal] = useState(false);
  const [editingTrainer, setEditingTrainer] = useState<Trainer | null>(null);
  const [deleteConfirmTrainer, setDeleteConfirmTrainer] = useState<Trainer | null>(null);
  const [deletingTrainer, setDeletingTrainer] = useState(false);
  const [trainerName, setTrainerName] = useState('');
  const [trainerPhone, setTrainerPhone] = useState('');
  const [trainerSpec, setTrainerSpec] = useState('');
  const [trainerShiftTiming, setTrainerShiftTiming] = useState('');
  const [trainerSalary, setTrainerSalary] = useState('');
  const [trainerOptionalDetails, setTrainerOptionalDetails] = useState('');

  // Shift Modal
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [editingShift, setEditingShift] = useState<GymShift | null>(null);
  const [shiftName, setShiftName] = useState('');
  const [shiftStartTime, setShiftStartTime] = useState('');
  const [shiftEndTime, setShiftEndTime] = useState('');
  const [shiftNotes, setShiftNotes] = useState('');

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
  const visibleMembers = useMemo(
    () => members.filter((m) => !m.is_archived),
    [members]
  );
  const freeRemaining = Math.max(0, FREE_MEMBER_LIMIT - visibleMembers.length);

  // Lock background page scroll whenever any modal is open
  useEffect(() => {
    const anyModalOpen =
      showMenuModal ||
      showAddModal ||
      Boolean(renewMember) ||
      Boolean(editMember) ||
      Boolean(deleteConfirmMember) ||
      Boolean(deleteConfirmTrainer) ||
      showTrainerModal ||
      showShiftModal ||
      showPaywall;
    if (!anyModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [
    showMenuModal,
    showAddModal,
    renewMember,
    editMember,
    deleteConfirmMember,
    deleteConfirmTrainer,
    showTrainerModal,
    showShiftModal,
    showPaywall,
  ]);

  const memberNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of members) {
      map.set(m.id, m.name);
    }
    return map;
  }, [members]);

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

    const list = members.filter((m) => {
      const daysLeft = getDaysUntilExpiryFromIso(m.expiry_date, todayIso);

      if (memberFilterTab === 'all') {
        if (m.is_archived && !q) return false;
      } else if (memberFilterTab === 'active') {
        if (m.is_archived || !m.is_active || daysLeft < 0) return false;
      } else if (memberFilterTab === 'expiring') {
        if (m.is_archived || !m.is_active || daysLeft < 0 || daysLeft > 5) return false;
      } else if (memberFilterTab === 'expired') {
        if (m.is_archived || !m.is_active || daysLeft >= 0) return false;
      }

      if (!q) return true;
      return m.name.toLowerCase().includes(q) || m.whatsapp_number.includes(q);
    });

    if (memberFilterTab === 'expiring') {
      return [...list].sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));
    }

    return list;
  }, [members, deferredSearch, memberFilterTab, todayIso]);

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
        payment?: PaymentSlice | null;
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
      router.refresh();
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
      router.refresh();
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
    setRenewStartDate(resolveIsoDateOrToday(member.expiry_date));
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
        payment?: PaymentSlice | null;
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
      router.refresh();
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
      router.refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save changes.');
    } finally {
      setSubmitting(false);
    }
  }

  // Trainers Handlers
  function openAddTrainerModal() {
    setFormError(null);
    setEditingTrainer(null);
    setTrainerName('');
    setTrainerPhone('');
    setTrainerSpec('');
    setTrainerShiftTiming('');
    setTrainerSalary('');
    setTrainerOptionalDetails('');
    setShowTrainerModal(true);
  }

  function openEditTrainerModal(trainer: Trainer) {
    setFormError(null);
    setEditingTrainer(trainer);
    setTrainerName(trainer.name);
    setTrainerPhone(trainer.phone);
    setTrainerSpec(trainer.specialization);
    setTrainerShiftTiming(trainer.shift_timing);
    setTrainerSalary(
      trainer.salary !== null && trainer.salary !== undefined ? String(trainer.salary) : ''
    );
    setTrainerOptionalDetails(trainer.optional_details ?? '');
    setShowTrainerModal(true);
  }

  async function handleSaveTrainer(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const cleanPhone = normalizeIndianPhone(trainerPhone);
    if (!isValidIndianPhone(cleanPhone)) {
      setFormError('Please enter a valid 10-digit Indian phone number.');
      return;
    }

    const trimmedSalary = trainerSalary.trim();
    let parsedSalary: number | null = null;
    if (trimmedSalary !== '') {
      const numericSalary = Number(trimmedSalary);
      if (!Number.isFinite(numericSalary) || numericSalary < 0) {
        setFormError('Please enter a valid non-negative salary amount.');
        return;
      }
      parsedSalary = Math.round(numericSalary * 100) / 100;
    }

    const trimmedOptional = trainerOptionalDetails.trim();

    setSubmitting(true);
    try {
      const url = editingTrainer
        ? `/api/trainers/${editingTrainer.id}`
        : '/api/trainers';
      const method = editingTrainer ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trainerName.trim(),
          phone: cleanPhone,
          specialization: trainerSpec.trim(),
          shift_timing: trainerShiftTiming.trim(),
          salary: parsedSalary,
          optional_details: trimmedOptional === '' ? null : trimmedOptional,
        }),
      });

      const json = (await res.json()) as {
        trainer?: Trainer;
        code?: string;
        error?: string;
      };

      if (res.status === 402 && json.code === 'SUBSCRIPTION_EXPIRED') {
        router.push('/subscription-expired');
        return;
      }

      if (!res.ok || !json.trainer) {
        setFormError(json.error ?? 'Failed to save trainer.');
        setSubmitting(false);
        return;
      }

      if (editingTrainer) {
        setTrainers((prev) =>
          prev.map((t) => (t.id === json.trainer!.id ? json.trainer! : t))
        );
      } else {
        setTrainers((prev) => [json.trainer!, ...prev]);
      }
      setShowTrainerModal(false);
      router.refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save trainer.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleTrainer(trainer: Trainer) {
    setActionError(null);
    const prevSnapshot = trainer;
    setTrainers((prev) =>
      prev.map((t) => (t.id === trainer.id ? { ...t, is_active: !t.is_active } : t))
    );

    try {
      const res = await fetch(`/api/trainers/${trainer.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !trainer.is_active }),
      });
      const json = (await res.json()) as { trainer?: Trainer; error?: string };
      if (!res.ok || !json.trainer) {
        setTrainers((prev) =>
          prev.map((t) => (t.id === prevSnapshot.id ? prevSnapshot : t))
        );
        setActionError(json.error ?? 'Could not update trainer status.');
        return;
      }
      setTrainers((prev) =>
        prev.map((t) => (t.id === json.trainer!.id ? json.trainer! : t))
      );
      router.refresh();
    } catch {
      setTrainers((prev) =>
        prev.map((t) => (t.id === prevSnapshot.id ? prevSnapshot : t))
      );
    }
  }

  async function handleDeleteTrainer(trainer: Trainer) {
    setActionError(null);
    const prevList = trainers;
    setTrainers((prev) => prev.filter((t) => t.id !== trainer.id));

    try {
      const res = await fetch(`/api/trainers/${trainer.id}`, { method: 'DELETE' });
      const json = (await res.json().catch(() => ({}))) as {
        code?: string;
        error?: string;
      };
      if (res.status === 402 && json.code === 'SUBSCRIPTION_EXPIRED') {
        router.push('/subscription-expired');
        return;
      }
      if (!res.ok) {
        setTrainers(prevList);
        setActionError(json.error ?? 'Could not delete trainer.');
        return;
      }
      router.refresh();
    } catch {
      setTrainers(prevList);
      setActionError('Network error while deleting trainer.');
    }
  }

  // Shifts Handlers
  function openAddShiftModal(preset?: { name: string; start: string; end: string; notes: string }) {
    setFormError(null);
    setEditingShift(null);
    setShiftName(preset?.name ?? '');
    setShiftStartTime(preset?.start ?? '');
    setShiftEndTime(preset?.end ?? '');
    setShiftNotes(preset?.notes ?? '');
    setShowShiftModal(true);
  }

  function openEditShiftModal(shift: GymShift) {
    setFormError(null);
    setEditingShift(shift);
    setShiftName(shift.name);
    setShiftStartTime(shift.start_time);
    setShiftEndTime(shift.end_time);
    setShiftNotes(shift.notes);
    setShowShiftModal(true);
  }

  async function handleSaveShift(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);

    try {
      const url = editingShift ? `/api/shifts/${editingShift.id}` : '/api/shifts';
      const method = editingShift ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: shiftName.trim(),
          start_time: shiftStartTime.trim(),
          end_time: shiftEndTime.trim(),
          notes: shiftNotes.trim(),
        }),
      });

      const json = (await res.json()) as {
        shift?: GymShift;
        code?: string;
        error?: string;
      };

      if (res.status === 402 && json.code === 'SUBSCRIPTION_EXPIRED') {
        router.push('/subscription-expired');
        return;
      }

      if (!res.ok || !json.shift) {
        setFormError(json.error ?? 'Failed to save shift.');
        setSubmitting(false);
        return;
      }

      if (editingShift) {
        setShifts((prev) =>
          prev.map((s) => (s.id === json.shift!.id ? json.shift! : s))
        );
      } else {
        setShifts((prev) => [...prev, json.shift!]);
      }
      setShowShiftModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save shift.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleShift(shift: GymShift) {
    setActionError(null);
    const prevSnapshot = shift;
    setShifts((prev) =>
      prev.map((s) => (s.id === shift.id ? { ...s, is_active: !s.is_active } : s))
    );

    try {
      const res = await fetch(`/api/shifts/${shift.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !shift.is_active }),
      });
      const json = (await res.json()) as { shift?: GymShift; error?: string };
      if (!res.ok || !json.shift) {
        setShifts((prev) =>
          prev.map((s) => (s.id === prevSnapshot.id ? prevSnapshot : s))
        );
        setActionError(json.error ?? 'Could not update shift.');
        return;
      }
      setShifts((prev) =>
        prev.map((s) => (s.id === json.shift!.id ? json.shift! : s))
      );
    } catch {
      setShifts((prev) =>
        prev.map((s) => (s.id === prevSnapshot.id ? prevSnapshot : s))
      );
    }
  }

  async function handleDeleteShift(shift: GymShift) {
    setActionError(null);
    const prevList = shifts;
    setShifts((prev) => prev.filter((s) => s.id !== shift.id));

    try {
      const res = await fetch(`/api/shifts/${shift.id}`, { method: 'DELETE' });
      if (!res.ok) {
        setShifts(prevList);
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setActionError(json.error ?? 'Could not remove shift.');
      }
    } catch {
      setShifts(prevList);
      setActionError('Network error while removing shift.');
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
                <span>Pro Active • Till {formatReadableDate(gym.plan_expiry_date)}</span>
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
        {/* Logged-in Gym Name & Contextual Action */}
        <div className={styles.topBarRow}>
          <div>
            <h1 className={styles.pageHeading}>{gym.gym_name}</h1>
            <p className={styles.pageSub}>
              {isPro
                ? 'Unlimited members & 1-click WhatsApp reminders unlocked.'
                : `${freeRemaining} free member slot${freeRemaining === 1 ? '' : 's'} remaining before ₹199 Pro upgrade.`}
            </p>
          </div>

          {mainTab === 'members' && (
            <button type="button" onClick={handleOpenAddMember} className="btnPrimary">
              <UserPlus size={18} />
              <span>Add Member</span>
            </button>
          )}
          {mainTab === 'trainers' && (
            <button type="button" onClick={openAddTrainerModal} className="btnPrimary">
              <Plus size={18} />
              <span>Add Trainer</span>
            </button>
          )}
          {mainTab === 'shifts' && (
            <button type="button" onClick={() => openAddShiftModal()} className="btnPrimary">
              <Plus size={18} />
              <span>Add Shift</span>
            </button>
          )}
        </div>

        {/* 4-Tab Dashboard Navigation */}
        <nav className={styles.mainTabsBar} role="tablist" aria-label="Dashboard sections">
          <button
            type="button"
            role="tab"
            aria-selected={mainTab === 'members'}
            onClick={() => setMainTab('members')}
            className={`${styles.mainTabBtn} ${
              mainTab === 'members' ? styles.mainTabBtnActive : ''
            }`}
          >
            <Users size={16} />
            <span>Members</span>
            <span className={styles.tabBadge}>{visibleMembers.length}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mainTab === 'trainers'}
            onClick={() => setMainTab('trainers')}
            className={`${styles.mainTabBtn} ${
              mainTab === 'trainers' ? styles.mainTabBtnActive : ''
            }`}
          >
            <Dumbbell size={16} />
            <span>Trainers</span>
            <span className={styles.tabBadge}>{trainers.length}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mainTab === 'shifts'}
            onClick={() => setMainTab('shifts')}
            className={`${styles.mainTabBtn} ${
              mainTab === 'shifts' ? styles.mainTabBtnActive : ''
            }`}
          >
            <Clock size={16} />
            <span>Shifts</span>
            <span className={styles.tabBadge}>{shifts.length}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mainTab === 'reports'}
            onClick={() => setMainTab('reports')}
            className={`${styles.mainTabBtn} ${
              mainTab === 'reports' ? styles.mainTabBtnActive : ''
            }`}
          >
            <BarChart3 size={16} />
            <span>Reports</span>
          </button>
        </nav>

        {actionError && <div className="errorAlert">{actionError}</div>}

        {/* TAB 1: MEMBERS */}
        {mainTab === 'members' && (
          <>
            {/* Member Khata Directory & Search */}
            <section className={`card ${styles.sectionCard}`}>
              <div className={styles.sectionHeader}>
                <div className={styles.sectionTitleWrap}>
                  <Users size={20} style={{ color: 'var(--accent-orange)' }} />
                  <h2 className={styles.sectionTitle}>Member Khata &amp; Permanent History</h2>
                  <span className={styles.countBadge}>{visibleMembers.length} total</span>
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
                      { id: 'all', label: 'All Members', count: visibleMembers.length },
                      { id: 'active', label: 'Active', count: metrics.activeCount },
                      { id: 'expiring', label: 'Expiring Soon', count: expiringMembers.length },
                      { id: 'expired', label: 'Expired', count: metrics.expiredCount },
                    ] as ReadonlyArray<{
                      id: MemberFilterTab;
                      label: string;
                      count?: number;
                    }>
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={memberFilterTab === tab.id}
                      onClick={() => setMemberFilterTab(tab.id)}
                      className={`${styles.filterTab} ${
                        memberFilterTab === tab.id ? styles.filterTabActive : ''
                      }`}
                    >
                      <span>{tab.label}</span>
                      {typeof tab.count === 'number' && (
                        <span className={styles.filterTabCount}>{tab.count}</span>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {filteredMembers.length === 0 ? (
                <div className={styles.emptyState}>
                  {visibleMembers.length === 0
                    ? 'No members added yet. Click "Add Member" to add your first member!'
                    : memberFilterTab === 'expiring' && !deferredSearch.trim()
                      ? 'No active members expiring in the next 5 days. You are all caught up!'
                      : 'No matching members found for this search or filter.'}
                </div>
              ) : (
                <div className={styles.tableScrollWrap}>
                  <table className={styles.memberTable}>
                    <thead>
                      <tr>
                        <th>Member Name</th>
                        <th>WhatsApp</th>
                        <th>Plan / Dates</th>
                        <th>Amounts</th>
                        <th>Address</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredMembers.map((member) => {
                        const daysLeft = getDaysUntilExpiryFromIso(member.expiry_date, todayIso);
                        const canSendExpiryReminder =
                          member.is_active &&
                          !member.is_archived &&
                          daysLeft >= 0 &&
                          daysLeft <= 5;
                        const directWhatsAppUrl = `https://wa.me/91${member.whatsapp_number}?text=${encodeURIComponent(
                          `Hello ${member.name}, regarding your gym membership at ${gym.gym_name}. Renewal amount: ${formatINR(Number(member.renewal_amount))}.`
                        )}`;

                        return (
                          <tr key={member.id}>
                            <td>
                              <div className={styles.tableNameCell}>
                                <span className={styles.tablePrimaryText}>{member.name}</span>
                                {renderMemberStatusBadge(member)}
                              </div>
                            </td>

                            <td>
                              <div className={styles.tableWhatsAppCell}>
                                <span className={`mono ${styles.tableMetaSub}`}>
                                  +91 {member.whatsapp_number}
                                </span>
                                {canSendExpiryReminder ? (
                                  <button
                                    type="button"
                                    onClick={() => handleSendWhatsAppReminder(member)}
                                    className={`${
                                      member.last_reminder_sent_at
                                        ? 'btnWhatsAppSent'
                                        : 'btnWhatsApp'
                                    } ${styles.tableSmallBtn}`}
                                  >
                                    {member.last_reminder_sent_at ? (
                                      <>
                                        <CheckCircle2 size={13} />
                                        <span>Sent ✓</span>
                                      </>
                                    ) : (
                                      <>
                                        <MessageCircle size={13} />
                                        <span>Send Reminder</span>
                                      </>
                                    )}
                                  </button>
                                ) : (
                                  <a
                                    href={directWhatsAppUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={`btnWhatsApp ${styles.tableSmallBtn}`}
                                  >
                                    <MessageCircle size={13} />
                                    <span>WhatsApp</span>
                                  </a>
                                )}
                              </div>
                            </td>

                            <td>
                              <div className={styles.tableMetaStack}>
                                <span className={styles.tableValueText}>
                                  {member.plan_months}{' '}
                                  {member.plan_months === 1 ? 'Month' : 'Months'}
                                </span>
                                <span className={styles.tableMetaSub}>
                                  Start: {formatReadableDate(member.start_date)}
                                </span>
                                <span className={styles.tableMetaSub}>
                                  Expiry: {formatReadableDate(member.expiry_date)}
                                </span>
                              </div>
                            </td>

                            <td>
                              <div className={styles.tableMetaStack}>
                                <span className={styles.tableValueText}>
                                  Paid: {formatINR(Number(member.amount_paid))}
                                </span>
                                <span className={styles.tableMetaSub}>
                                  Renewal: {formatINR(Number(member.renewal_amount))}
                                </span>
                              </div>
                            </td>

                            <td>
                              <div className={styles.tableAddressCell} title={member.address || ''}>
                                {member.address || '—'}
                              </div>
                            </td>

                            <td>
                              <div className={styles.tableActionsCell}>
                                <button
                                  type="button"
                                  onClick={() => openRenewModal(member)}
                                  className={`btnPrimary ${styles.tableSmallBtn}`}
                                >
                                  <RefreshCw size={12} />
                                  <span>Renew Plan</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => openEditModal(member)}
                                  className={`btnSecondary ${styles.tableSmallBtn}`}
                                >
                                  <Edit3 size={12} />
                                  <span>Edit</span>
                                </button>

                                {!member.is_archived && !member.is_active && (
                                  <button
                                    type="button"
                                    onClick={() => handleMemberStatusAction(member, 'activate')}
                                    className={`btnSecondary ${styles.tableSmallBtn}`}
                                  >
                                    <PlayCircle size={12} />
                                    <span>Activate</span>
                                  </button>
                                )}

                                {member.is_archived ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleMemberStatusAction(member, 'unarchive')
                                    }
                                    className={`btnSecondary ${styles.tableSmallBtn}`}
                                  >
                                    <ArchiveRestore size={12} />
                                    <span>Restore</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setDeleteConfirmMember(member)}
                                    className={styles.tableDangerBtn}
                                  >
                                    <Trash2 size={12} />
                                    <span>Delete</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}

        {/* TAB 2: TRAINERS */}
        {mainTab === 'trainers' && (
          <section className={`card ${styles.sectionCard}`}>
            <div className={styles.sectionHeader}>
              <div className={styles.sectionTitleWrap}>
                <Dumbbell size={20} style={{ color: 'var(--accent-orange)' }} />
                <h2 className={styles.sectionTitle}>Gym Trainers</h2>
                <span className={styles.countBadge}>{trainers.length}</span>
              </div>
              <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Manage coach specialization &amp; shift timings
              </span>
            </div>

            {trainers.length === 0 ? (
              <div className={styles.emptyState}>
                No trainers added yet. Click &ldquo;Add Trainer&rdquo; to add your gym staff
                and shift details.
              </div>
            ) : (
              <div className={styles.membersGrid}>
                {trainers.map((trainer) => (
                  <article key={trainer.id} className={styles.memberCard}>
                    <div className={styles.memberTop}>
                      <div>
                        <h3 className={styles.memberName}>{trainer.name}</h3>
                        <span className={`mono ${styles.memberPhone}`}>
                          +91 {trainer.phone}
                        </span>
                      </div>
                      <span
                        className={`${styles.statusPill} ${
                          trainer.is_active ? styles.pillActive : styles.pillMuted
                        }`}
                      >
                        {trainer.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </div>

                    <div className={styles.memberDetails}>
                      <div>
                        <span className={styles.detailLabel}>Specialization</span>
                        <span className={styles.detailValue}>
                          {trainer.specialization || 'General Fitness'}
                        </span>
                      </div>
                      <div>
                        <span className={styles.detailLabel}>Shift / Timing</span>
                        <span className={styles.detailValue}>
                          {trainer.shift_timing || 'Flexible'}
                        </span>
                      </div>
                      <div>
                        <span className={styles.detailLabel}>Salary</span>
                        <span className={styles.detailValue}>
                          {trainer.salary !== null && trainer.salary !== undefined
                            ? formatINR(Number(trainer.salary))
                            : 'Not set'}
                        </span>
                      </div>
                    </div>

                    {trainer.optional_details && (
                      <div
                        className={styles.memberAddress}
                        title={trainer.optional_details}
                      >
                        Optional: {trainer.optional_details}
                      </div>
                    )}

                    <div className={styles.memberActions}>
                      <button
                        type="button"
                        onClick={() => openEditTrainerModal(trainer)}
                        className={`btnSecondary ${styles.smallBtn}`}
                      >
                        <Edit3 size={13} />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleTrainer(trainer)}
                        className={`btnSecondary ${styles.smallBtn}`}
                      >
                        {trainer.is_active ? (
                          <>
                            <PauseCircle size={13} />
                            <span>Set Inactive</span>
                          </>
                        ) : (
                          <>
                            <PlayCircle size={13} />
                            <span>Set Active</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeleteConfirmTrainer(trainer)}
                        className={styles.dangerTextBtn}
                      >
                        <Trash2 size={13} />
                        <span>Delete</span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: SHIFTS */}
        {mainTab === 'shifts' && (
          <section className={`card ${styles.sectionCard}`}>
            <div className={styles.sectionHeader}>
              <div className={styles.sectionTitleWrap}>
                <Clock size={20} style={{ color: 'var(--accent-orange)' }} />
                <h2 className={styles.sectionTitle}>Gym Batch &amp; Shift Timings</h2>
                <span className={styles.countBadge}>{shifts.length}</span>
              </div>
              <div className={styles.presetRow}>
                <button
                  type="button"
                  onClick={() =>
                    openAddShiftModal({
                      name: 'Morning Batch',
                      start: '05:30 AM',
                      end: '10:30 AM',
                      notes: 'Strength & Cardio Floor',
                    })
                  }
                  className={`btnSecondary ${styles.smallBtn}`}
                >
                  + Morning Preset
                </button>
                <button
                  type="button"
                  onClick={() =>
                    openAddShiftModal({
                      name: 'Evening Batch',
                      start: '04:30 PM',
                      end: '09:30 PM',
                      notes: 'General & Personal Training',
                    })
                  }
                  className={`btnSecondary ${styles.smallBtn}`}
                >
                  + Evening Preset
                </button>
              </div>
            </div>

            {shifts.length === 0 ? (
              <div className={styles.emptyState}>
                No shifts configured yet. Use a preset above or click &ldquo;Add Shift&rdquo; to
                define Morning, Evening, or Custom gym batches.
              </div>
            ) : (
              <div className={styles.membersGrid}>
                {shifts.map((shift) => (
                  <article key={shift.id} className={styles.memberCard}>
                    <div className={styles.memberTop}>
                      <div>
                        <h3 className={styles.memberName}>{shift.name}</h3>
                        <span className={`mono ${styles.memberPhone}`}>
                          {shift.start_time} — {shift.end_time}
                        </span>
                      </div>
                      <span
                        className={`${styles.statusPill} ${
                          shift.is_active ? styles.pillActive : styles.pillMuted
                        }`}
                      >
                        {shift.is_active ? 'Active' : 'Paused'}
                      </span>
                    </div>

                    {shift.notes && (
                      <div className={styles.memberAddress} title={shift.notes}>
                        Notes: {shift.notes}
                      </div>
                    )}

                    <div className={styles.memberActions}>
                      <button
                        type="button"
                        onClick={() => openEditShiftModal(shift)}
                        className={`btnSecondary ${styles.smallBtn}`}
                      >
                        <Edit3 size={13} />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleShift(shift)}
                        className={`btnSecondary ${styles.smallBtn}`}
                      >
                        {shift.is_active ? (
                          <>
                            <PauseCircle size={13} />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <PlayCircle size={13} />
                            <span>Activate</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteShift(shift)}
                        className={styles.dangerTextBtn}
                      >
                        <Trash2 size={13} />
                        <span>Remove</span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 4: REPORTS */}
        {mainTab === 'reports' && (
          <>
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
                  style={{
                    color: metrics.expiringCount > 0 ? 'var(--accent-orange)' : undefined,
                  }}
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
                <span className={styles.metricHint}>Available in permanent search</span>
              </div>
            </section>

            <section className={`card ${styles.sectionCard}`}>
              <div className={styles.sectionHeader}>
                <div className={styles.sectionTitleWrap}>
                  <BarChart3 size={20} style={{ color: 'var(--accent-orange)' }} />
                  <h2 className={styles.sectionTitle}>Current Month Payment History</h2>
                  <span className={styles.countBadge}>{monthlyPayments.length}</span>
                </div>
                <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                  Total: <strong style={{ color: 'var(--accent-whatsapp)' }}>{formatINR(metrics.monthlyRevenue)}</strong>
                </span>
              </div>

              {monthlyPayments.length === 0 ? (
                <div className={styles.emptyState}>
                  No fee collections recorded in the current calendar month yet.
                </div>
              ) : (
                <div className={styles.paymentList}>
                  {monthlyPayments.map((payment) => {
                    const memberName =
                      memberNameById.get(payment.member_id) ?? 'Gym Member';
                    return (
                      <div key={payment.id} className={styles.paymentRow}>
                        <div className={styles.paymentMeta}>
                          <span className={styles.paymentTitle}>{memberName}</span>
                          <span className={styles.paymentSub}>
                            {payment.payment_type === 'renewal' ? 'Renewal' : 'New Joining'} •{' '}
                            {payment.plan_months} month{payment.plan_months === 1 ? '' : 's'} •{' '}
                            {formatReadableDate(payment.paid_at)}
                          </span>
                        </div>
                        <div className={styles.paymentRight}>
                          <span className={styles.paymentAmount}>
                            {formatINR(Number(payment.amount))}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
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

      {/* Add / Edit Trainer Modal */}
      {showTrainerModal && (
        <div className={styles.modalBackdrop} role="dialog" aria-modal="true">
          <div className={`card ${styles.modalCard}`}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>
                {editingTrainer ? 'Edit Trainer' : 'Add Gym Trainer'}
              </h2>
              <button
                type="button"
                onClick={() => setShowTrainerModal(false)}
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

            <form onSubmit={handleSaveTrainer} className={styles.form}>
              <div>
                <label className="fieldLabel">Trainer Name *</label>
                <input
                  type="text"
                  required
                  className="inputField"
                  placeholder="Amit Singh"
                  value={trainerName}
                  onChange={(e) => setTrainerName(e.target.value)}
                />
              </div>

              <div>
                <label className="fieldLabel">Phone Number (10-digit Indian) *</label>
                <div className={styles.phoneWrap}>
                  <span className={styles.phonePrefix}>+91</span>
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    className={styles.phoneInput}
                    placeholder="9876543210"
                    value={trainerPhone}
                    onChange={(e) =>
                      setTrainerPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                    }
                  />
                </div>
              </div>

              <div>
                <label className="fieldLabel">Specialization</label>
                <input
                  type="text"
                  className="inputField"
                  placeholder="Strength & Conditioning, Fat Loss"
                  value={trainerSpec}
                  onChange={(e) => setTrainerSpec(e.target.value)}
                />
              </div>

              <div>
                <label className="fieldLabel">Shift / Timing</label>
                <input
                  type="text"
                  className="inputField"
                  placeholder="6:00 AM - 11:00 AM & 5:00 PM - 9:00 PM"
                  value={trainerShiftTiming}
                  onChange={(e) => setTrainerShiftTiming(e.target.value)}
                />
              </div>

              <div>
                <label className="fieldLabel">Salary</label>
                <div className={styles.phoneWrap}>
                  <span className={styles.phonePrefix}>₹</span>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    className={styles.phoneInput}
                    placeholder="15000 (optional)"
                    value={trainerSalary}
                    onChange={(e) => setTrainerSalary(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label className="fieldLabel">Optional</label>
                <textarea
                  rows={2}
                  className="inputField"
                  placeholder="Optional extra details (notes, certifications, etc.)"
                  value={trainerOptionalDetails}
                  onChange={(e) => setTrainerOptionalDetails(e.target.value)}
                />
              </div>

              <div className={styles.modalActions}>
                <button
                  type="button"
                  onClick={() => setShowTrainerModal(false)}
                  className="btnSecondary"
                >
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className="btnPrimary">
                  {submitting ? 'Saving...' : editingTrainer ? 'Save' : 'Add Trainer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Shift Modal */}
      {showShiftModal && (
        <div className={styles.modalBackdrop} role="dialog" aria-modal="true">
          <div className={`card ${styles.modalCard}`}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>
                {editingShift ? 'Edit Shift' : 'Add Gym Shift'}
              </h2>
              <button
                type="button"
                onClick={() => setShowShiftModal(false)}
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

            <form onSubmit={handleSaveShift} className={styles.form}>
              <div>
                <label className="fieldLabel">Shift Name *</label>
                <input
                  type="text"
                  required
                  className="inputField"
                  placeholder="Morning Batch / Ladies Hour / Evening Batch"
                  value={shiftName}
                  onChange={(e) => setShiftName(e.target.value)}
                />
              </div>

              <div className={styles.twoCol}>
                <div>
                  <label className="fieldLabel">Start Time *</label>
                  <input
                    type="text"
                    required
                    className="inputField"
                    placeholder="06:00 AM"
                    value={shiftStartTime}
                    onChange={(e) => setShiftStartTime(e.target.value)}
                  />
                </div>
                <div>
                  <label className="fieldLabel">End Time *</label>
                  <input
                    type="text"
                    required
                    className="inputField"
                    placeholder="10:30 AM"
                    value={shiftEndTime}
                    onChange={(e) => setShiftEndTime(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label className="fieldLabel">Notes</label>
                <input
                  type="text"
                  className="inputField"
                  placeholder="General Floor + Cardio"
                  value={shiftNotes}
                  onChange={(e) => setShiftNotes(e.target.value)}
                />
              </div>

              <div className={styles.modalActions}>
                <button
                  type="button"
                  onClick={() => setShowShiftModal(false)}
                  className="btnSecondary"
                >
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className="btnPrimary">
                  {submitting ? 'Saving...' : editingShift ? 'Save Shift' : 'Add Shift'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Member Confirmation Modal */}
      {deleteConfirmMember && (
        <div className={styles.modalBackdrop} role="dialog" aria-modal="true">
          <div className={`card ${styles.modalCard} ${styles.deleteModalCard}`}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>Delete Member?</h2>
              <button
                type="button"
                disabled={deletingMember}
                onClick={() => setDeleteConfirmMember(null)}
                className="btnSecondary"
                style={{ padding: '6px 10px' }}
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>

            <div className={styles.deleteWarningBox}>
              Are you sure you want to delete{' '}
              <strong style={{ color: '#FFFFFF' }}>{deleteConfirmMember.name}</strong> (+91{' '}
              {deleteConfirmMember.whatsapp_number})? They will be removed from your active
              member list while keeping permanent payment history intact.
            </div>

            <div className={styles.modalActions}>
              <button
                type="button"
                disabled={deletingMember}
                onClick={() => setDeleteConfirmMember(null)}
                className="btnSecondary"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingMember}
                onClick={async () => {
                  const target = deleteConfirmMember;
                  setDeletingMember(true);
                  try {
                    await handleMemberStatusAction(target, 'archive');
                  } finally {
                    setDeletingMember(false);
                    setDeleteConfirmMember(null);
                  }
                }}
                className={styles.dangerSolidBtn}
              >
                <Trash2 size={15} />
                <span>{deletingMember ? 'Deleting...' : 'Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Trainer Confirmation Modal */}
      {deleteConfirmTrainer && (
        <div className={styles.modalBackdrop} role="dialog" aria-modal="true">
          <div className={`card ${styles.modalCard} ${styles.deleteModalCard}`}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>Delete Trainer?</h2>
              <button
                type="button"
                disabled={deletingTrainer}
                onClick={() => setDeleteConfirmTrainer(null)}
                className="btnSecondary"
                style={{ padding: '6px 10px' }}
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>

            <div className={styles.deleteWarningBox}>
              Are you sure you want to delete{' '}
              <strong style={{ color: '#FFFFFF' }}>{deleteConfirmTrainer.name}</strong> (+91{' '}
              {deleteConfirmTrainer.phone})? This trainer will be permanently removed from your
              gym trainers list.
            </div>

            <div className={styles.modalActions}>
              <button
                type="button"
                disabled={deletingTrainer}
                onClick={() => setDeleteConfirmTrainer(null)}
                className="btnSecondary"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingTrainer}
                onClick={async () => {
                  const target = deleteConfirmTrainer;
                  setDeletingTrainer(true);
                  try {
                    await handleDeleteTrainer(target);
                  } finally {
                    setDeletingTrainer(false);
                    setDeleteConfirmTrainer(null);
                  }
                }}
                className={styles.dangerSolidBtn}
              >
                <Trash2 size={15} />
                <span>{deletingTrainer ? 'Deleting...' : 'Delete'}</span>
              </button>
            </div>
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
