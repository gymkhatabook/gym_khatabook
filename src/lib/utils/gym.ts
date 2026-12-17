import {
  addMonths,
  differenceInCalendarDays,
  format,
  isValid,
  parseISO,
} from 'date-fns';
import type { Gym } from '@/types/database';

export const FREE_MEMBER_LIMIT = 5;
export const PRO_PLAN_PRICE_INR = 199;
export const PRO_PLAN_PRICE_PAISE = 19900;
export const PRO_PLAN_DURATION_DAYS = 30;

/**
 * Normalizes an Indian mobile/WhatsApp number to 10 digits.
 * Strips whitespace, hyphens, parentheses, leading +91 / 91 / 0.
 */
export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function isValidIndianPhone(digits: string): boolean {
  return /^[6-9]\d{9}$/.test(digits);
}

/**
 * Calculates exact calendar-month expiry date using date-fns addMonths.
 * Example: 2026-01-15 + 1 month -> 2026-02-15.
 */
export function calculateMemberExpiry(
  startDateIso: string,
  planMonths: number
): string {
  const parsed = parseISO(startDateIso);
  if (!isValid(parsed)) {
    throw new Error('Invalid start date format. Expected YYYY-MM-DD.');
  }
  if (!Number.isInteger(planMonths) || planMonths < 1 || planMonths > 120) {
    throw new Error('Plan duration must be an integer between 1 and 120 months.');
  }
  return format(addMonths(parsed, planMonths), 'yyyy-MM-dd');
}

export function getTodayIsoDate(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function getDaysUntilExpiry(
  expiryDateIso: string,
  referenceDate: Date = new Date()
): number {
  const expiry = parseISO(expiryDateIso);
  if (!isValid(expiry)) return -999;
  const todayMidnight = parseISO(format(referenceDate, 'yyyy-MM-dd'));
  return differenceInCalendarDays(expiry, todayMidnight);
}

export function getDaysUntilExpiryFromIso(
  expiryDateIso: string,
  todayIso: string
): number {
  const expiry = parseISO(expiryDateIso);
  const todayMidnight = parseISO(todayIso);
  if (!isValid(expiry) || !isValid(todayMidnight)) return -999;
  return differenceInCalendarDays(expiry, todayMidnight);
}

export function formatReadableDate(dateIso: string | null | undefined): string {
  if (!dateIso) return '—';
  const parsed = parseISO(dateIso);
  if (!isValid(parsed)) {
    const fallback = new Date(dateIso);
    if (Number.isNaN(fallback.getTime())) return '—';
    return format(fallback, 'dd MMM yyyy');
  }
  return format(parsed, 'dd MMM yyyy');
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

/**
 * Exact WhatsApp reminder URL & message template required by specification.
 */
export function buildWhatsAppReminderUrl(params: {
  memberName: string;
  daysLeft: number;
  gymName: string;
  renewalAmount: number;
  whatsappNumber: string;
}): string {
  const phone = normalizeIndianPhone(params.whatsappNumber);
  const safeDays = Math.max(0, Math.floor(params.daysLeft));
  const amountText = Number.isInteger(params.renewalAmount)
    ? String(params.renewalAmount)
    : params.renewalAmount.toFixed(2);

  const message = [
    `Dear ${params.memberName}, your gym membership is going to expire within ${safeDays} days, so renew your membership to be a part of ${params.gymName}.`,
    `Membership payable amount: ₹${amountText}`,
    `Thank you`,
  ].join('\n');

  return `https://wa.me/91${phone}?text=${encodeURIComponent(message)}`;
}

export function hasActiveProSubscription(
  gym: Pick<Gym, 'subscription_status' | 'plan_expiry_date'>,
  referenceNowMs: number = Date.now()
): boolean {
  if (gym.subscription_status !== 'active') return false;
  if (!gym.plan_expiry_date) return false;
  return new Date(gym.plan_expiry_date).getTime() > referenceNowMs;
}

/**
 * Returns true if the gym is locked out from dashboard access and must renew for ₹199.
 * - Free plan gyms with no expired paid plan can access up to 5 members.
 * - Once a paid plan expires (now > plan_expiry_date) or status is expired/suspended, access is locked.
 */
export function isGymSubscriptionLocked(
  gym: Pick<Gym, 'subscription_status' | 'plan_expiry_date'>,
  referenceNowMs: number = Date.now()
): boolean {
  if (gym.subscription_status === 'expired' || gym.subscription_status === 'suspended') {
    return true;
  }
  if (gym.plan_expiry_date) {
    return new Date(gym.plan_expiry_date).getTime() <= referenceNowMs;
  }
  return false;
}

export function getConfiguredSuperAdminId(): string | null {
  const configured = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  return configured || null;
}

export function isSuperAdminEmail(email: string | undefined | null): boolean {
  if (!email) return false;
  const configured = getConfiguredSuperAdminId();
  if (!configured) return false;
  return email.trim().toLowerCase() === configured;
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  if (local.length <= 2) {
    return `${local[0] ?? '*'}*@${domain}`;
  }
  const visible = local.slice(0, 2);
  const hidden = '*'.repeat(Math.min(6, Math.max(2, local.length - 2)));
  return `${visible}${hidden}@${domain}`;
}
