-- Gym KhataBook - Complete Supabase PostgreSQL Schema
-- Run this script in the Supabase SQL Editor.

create extension if not exists "pgcrypto";

-- ============================================================================
-- 1. TABLES
-- ============================================================================

create table if not exists public.gyms (
  id uuid primary key references auth.users(id) on delete cascade,
  gym_name text not null,
  owner_name text not null,
  whatsapp_number text not null unique,
  full_address text not null,
  email text not null unique,
  subscription_status text not null default 'free'
    check (subscription_status in ('free', 'active', 'expired', 'suspended')),
  plan_expiry_date timestamptz null,
  razorpay_customer_id text null,
  razorpay_last_payment_id text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint gyms_whatsapp_10_digits check (whatsapp_number ~ '^[0-9]{10}$')
);

create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  name text not null,
  whatsapp_number text not null,
  address text not null default '',
  start_date date not null,
  plan_months integer not null check (plan_months >= 1 and plan_months <= 120),
  expiry_date date not null,
  amount_paid numeric(10, 2) not null default 0 check (amount_paid >= 0),
  renewal_amount numeric(10, 2) not null default 0 check (renewal_amount >= 0),
  is_active boolean not null default true,
  is_archived boolean not null default false,
  archived_at timestamptz null,
  last_reminder_sent_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint members_gym_whatsapp_unique unique (gym_id, whatsapp_number),
  constraint members_whatsapp_10_digits check (whatsapp_number ~ '^[0-9]{10}$')
);

create table if not exists public.member_payments (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  amount numeric(10, 2) not null check (amount >= 0),
  plan_months integer not null check (plan_months >= 1 and plan_months <= 120),
  payment_type text not null default 'initial' check (payment_type in ('initial', 'renewal')),
  paid_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.subscription_payments (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  razorpay_order_id text not null unique,
  razorpay_payment_id text null unique,
  razorpay_signature text null,
  amount_paise integer not null default 19900 check (amount_paise > 0),
  currency text not null default 'INR',
  status text not null default 'created' check (status in ('created', 'captured', 'failed')),
  verified_via text null check (verified_via in ('client_verify', 'webhook')),
  paid_at timestamptz null,
  created_at timestamptz not null default now()
);

create table if not exists public.email_otps (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  purpose text not null check (purpose in ('signup_verification', 'password_reset')),
  otp_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 5 check (max_attempts > 0),
  used_at timestamptz null,
  created_at timestamptz not null default now()
);

create table if not exists public.trainers (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  name text not null,
  phone text not null,
  specialization text not null default '',
  shift_timing text not null default '',
  salary numeric(10, 2) null check (salary is null or salary >= 0),
  optional_details text null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint trainers_phone_10_digits check (phone ~ '^[0-9]{10}$')
);

create table if not exists public.gym_shifts (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms(id) on delete cascade,
  name text not null,
  start_time text not null,
  end_time text not null,
  notes text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- 2. INDEXES
-- ============================================================================

create index if not exists idx_gyms_email_lower on public.gyms (lower(email));
create index if not exists idx_gyms_whatsapp on public.gyms (whatsapp_number);
create index if not exists idx_members_gym_id on public.members (gym_id);
create index if not exists idx_members_gym_expiry on public.members (gym_id, expiry_date);
create index if not exists idx_members_gym_archived_expiry on public.members (gym_id, is_archived, expiry_date);
create index if not exists idx_members_gym_name on public.members (gym_id, lower(name));
create index if not exists idx_member_payments_gym_paid_at on public.member_payments (gym_id, paid_at desc);
create index if not exists idx_member_payments_gym_date on public.member_payments (gym_id, created_at desc);
create index if not exists idx_subscription_payments_gym_created on public.subscription_payments (gym_id, created_at desc);
create index if not exists idx_email_otps_lookup on public.email_otps (lower(email), purpose, created_at desc);
create index if not exists idx_email_otps_expires_at on public.email_otps (expires_at);
create index if not exists idx_trainers_gym_id on public.trainers (gym_id);
create index if not exists idx_gym_shifts_gym_id on public.gym_shifts (gym_id);

-- ============================================================================
-- 3. TRIGGER FUNCTIONS (UPDATED_AT, GUARDRAILS, PAYWALL ENFORCEMENT)
-- ============================================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_gyms_updated_at on public.gyms;
create trigger trg_gyms_updated_at
  before update on public.gyms
  for each row execute function public.set_updated_at();

drop trigger if exists trg_members_updated_at on public.members;
create trigger trg_members_updated_at
  before update on public.members
  for each row execute function public.set_updated_at();

drop trigger if exists trg_trainers_updated_at on public.trainers;
create trigger trg_trainers_updated_at
  before update on public.trainers
  for each row execute function public.set_updated_at();

drop trigger if exists trg_gym_shifts_updated_at on public.gym_shifts;
create trigger trg_gym_shifts_updated_at
  before update on public.gym_shifts
  for each row execute function public.set_updated_at();

-- Prevent gym owners from mutating their own subscription_status or plan_expiry_date directly via anon/authenticated JWT
create or replace function public.protect_gym_subscription_fields()
returns trigger
language plpgsql
as $$
declare
  jwt_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
begin
  if jwt_role <> 'service_role' and auth.uid() is not null then
    if new.subscription_status is distinct from old.subscription_status
       or new.plan_expiry_date is distinct from old.plan_expiry_date
       or new.razorpay_last_payment_id is distinct from old.razorpay_last_payment_id then
      raise exception 'Subscription fields can only be updated by verified server workflows.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_gym_subscription on public.gyms;
create trigger trg_protect_gym_subscription
  before update on public.gyms
  for each row execute function public.protect_gym_subscription_fields();

-- Server-side DB enforcement for the 5-member free limit & 30-day lockout
create or replace function public.check_gym_member_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_expiry timestamptz;
  v_member_count integer;
begin
  select subscription_status, plan_expiry_date
  into v_status, v_expiry
  from public.gyms
  where id = new.gym_id;

  if not found then
    raise exception 'GYM_NOT_FOUND: Gym profile does not exist.';
  end if;

  if v_status = 'active' and v_expiry is not null and v_expiry > now() then
    return new;
  end if;

  if v_status = 'free' and (v_expiry is null or v_expiry > now()) then
    select count(*)
    into v_member_count
    from public.members
    where gym_id = new.gym_id;

    if v_member_count >= 5 then
      raise exception 'FREE_LIMIT_REACHED: Free plan supports up to 5 members. Pay ₹199 for 30 days unlimited.'
        using errcode = 'P0001';
    end if;

    return new;
  end if;

  raise exception 'SUBSCRIPTION_EXPIRED: Your 30-day subscription has expired. Renew for ₹199 to continue.'
    using errcode = 'P0001';
end;
$$;

drop trigger if exists trg_check_gym_member_limit on public.members;
create trigger trg_check_gym_member_limit
  before insert on public.members
  for each row execute function public.check_gym_member_limit();

-- ============================================================================
-- 4. ROW LEVEL SECURITY (RLS)
-- ============================================================================

alter table public.gyms enable row level security;
alter table public.members enable row level security;
alter table public.member_payments enable row level security;
alter table public.subscription_payments enable row level security;
alter table public.email_otps enable row level security;
alter table public.trainers enable row level security;
alter table public.gym_shifts enable row level security;
-- No anon/authenticated policies on email_otps: strictly managed server-side via service_role.

-- Gyms policies
drop policy if exists "Gyms can view own profile" on public.gyms;
create policy "Gyms can view own profile"
  on public.gyms for select
  using (auth.uid() = id);

drop policy if exists "Gyms can insert own profile" on public.gyms;
create policy "Gyms can insert own profile"
  on public.gyms for insert
  with check (auth.uid() = id);

drop policy if exists "Gyms can update own profile" on public.gyms;
create policy "Gyms can update own profile"
  on public.gyms for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Members policies (NO DELETE policy: permanent member history via soft archive)
drop policy if exists "Gyms can view own members" on public.members;
create policy "Gyms can view own members"
  on public.members for select
  using (auth.uid() = gym_id);

drop policy if exists "Gyms can insert own members" on public.members;
create policy "Gyms can insert own members"
  on public.members for insert
  with check (auth.uid() = gym_id);

drop policy if exists "Gyms can update own members" on public.members;
create policy "Gyms can update own members"
  on public.members for update
  using (auth.uid() = gym_id)
  with check (auth.uid() = gym_id);

-- Member payments policies
drop policy if exists "Gyms can view own member payments" on public.member_payments;
create policy "Gyms can view own member payments"
  on public.member_payments for select
  using (auth.uid() = gym_id);

drop policy if exists "Gyms can insert own member payments" on public.member_payments;
create policy "Gyms can insert own member payments"
  on public.member_payments for insert
  with check (auth.uid() = gym_id);

-- Subscription payments policies (writes handled by service_role only)
drop policy if exists "Gyms can view own subscription payments" on public.subscription_payments;
create policy "Gyms can view own subscription payments"
  on public.subscription_payments for select
  using (auth.uid() = gym_id);

-- Trainers policies
drop policy if exists "Gyms can view own trainers" on public.trainers;
create policy "Gyms can view own trainers"
  on public.trainers for select
  using (auth.uid() = gym_id);

drop policy if exists "Gyms can insert own trainers" on public.trainers;
create policy "Gyms can insert own trainers"
  on public.trainers for insert
  with check (auth.uid() = gym_id);

drop policy if exists "Gyms can update own trainers" on public.trainers;
create policy "Gyms can update own trainers"
  on public.trainers for update
  using (auth.uid() = gym_id)
  with check (auth.uid() = gym_id);

drop policy if exists "Gyms can delete own trainers" on public.trainers;
create policy "Gyms can delete own trainers"
  on public.trainers for delete
  using (auth.uid() = gym_id);

-- Gym shifts policies
drop policy if exists "Gyms can view own shifts" on public.gym_shifts;
create policy "Gyms can view own shifts"
  on public.gym_shifts for select
  using (auth.uid() = gym_id);

drop policy if exists "Gyms can insert own shifts" on public.gym_shifts;
create policy "Gyms can insert own shifts"
  on public.gym_shifts for insert
  with check (auth.uid() = gym_id);

drop policy if exists "Gyms can update own shifts" on public.gym_shifts;
create policy "Gyms can update own shifts"
  on public.gym_shifts for update
  using (auth.uid() = gym_id)
  with check (auth.uid() = gym_id);

drop policy if exists "Gyms can delete own shifts" on public.gym_shifts;
create policy "Gyms can delete own shifts"
  on public.gym_shifts for delete
  using (auth.uid() = gym_id);
