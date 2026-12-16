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

export interface DashboardMetrics {
  monthlyRevenue: number;
  activeMembers: number;
  expiringIn5Days: number;
  expiredMembers: number;
  totalMembersCount: number;
}
