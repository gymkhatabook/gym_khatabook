export type SubscriptionStatus = 'free' | 'active' | 'expired' | 'suspended';

export interface Gym {
  id: string;
  gym_name: string;
  owner_name: string;
  whatsapp_number: string;
  full_address: string;
  email: string;
  subscription_status: SubscriptionStatus;
  plan_expiry_date: string | null;
  razorpay_customer_id: string | null;
  razorpay_last_payment_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Member {
  id: string;
  gym_id: string;
  name: string;
  whatsapp_number: string;
  address: string;
  start_date: string; // YYYY-MM-DD
  plan_months: number;
  expiry_date: string; // YYYY-MM-DD
  amount_paid: number;
  renewal_amount: number;
  is_active: boolean;
  is_archived: boolean;
  archived_at: string | null;
  last_reminder_sent_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface MemberPayment {
  id: string;
  gym_id: string;
  member_id: string;
  amount: number;
  plan_months: number;
  payment_type: 'initial' | 'renewal';
  paid_at: string;
  created_at: string;
}

export interface SubscriptionPayment {
  id: string;
  gym_id: string;
  razorpay_order_id: string;
  razorpay_payment_id: string | null;
  razorpay_signature: string | null;
  amount_paise: number;
  currency: string;
  status: 'created' | 'captured' | 'failed';
  verified_via: 'client_verify' | 'webhook' | null;
  paid_at: string | null;
  created_at: string;
}

export interface SuperAdminGymRow {
  id: string;
  gym_name: string;
  owner_name: string;
  whatsapp_number: string;
  full_address: string;
  email: string;
  subscription_status: SubscriptionStatus;
  plan_expiry_date: string | null;
  created_at: string;
  total_member_count: number;
}

export interface Trainer {
  id: string;
  gym_id: string;
  name: string;
  phone: string;
  specialization: string;
  shift_timing: string;
  salary: number | null;
  optional_details: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface GymShift {
  id: string;
  gym_id: string;
  name: string;
  start_time: string;
  end_time: string;
  notes: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export const GYM_SELECT_COLUMNS =
  'id, gym_name, owner_name, whatsapp_number, full_address, email, subscription_status, plan_expiry_date, razorpay_customer_id, razorpay_last_payment_id, created_at, updated_at' as const;

export const MEMBER_SELECT_COLUMNS =
  'id, gym_id, name, whatsapp_number, address, start_date, plan_months, expiry_date, amount_paid, renewal_amount, is_active, is_archived, archived_at, last_reminder_sent_at, created_at, updated_at' as const;

export const PAYMENT_SUMMARY_COLUMNS =
  'id, member_id, amount, plan_months, payment_type, paid_at' as const;

export const TRAINER_SELECT_COLUMNS =
  'id, gym_id, name, phone, specialization, shift_timing, salary, optional_details, is_active, created_at, updated_at' as const;

export const GYM_SHIFT_SELECT_COLUMNS =
  'id, gym_id, name, start_time, end_time, notes, is_active, created_at, updated_at' as const;

export interface DashboardMetrics {
  monthlyRevenue: number;
  activeMembers: number;
  expiringIn5Days: number;
  expiredMembers: number;
  totalMembersCount: number;
}
