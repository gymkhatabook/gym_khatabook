import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
  FREE_MEMBER_LIMIT,
  calculateMemberExpiry,
  hasActiveProSubscription,
  isGymSubscriptionLocked,
  isValidIndianPhone,
  normalizeIndianPhone,
} from '@/lib/utils/gym';
import {
  GYM_SELECT_COLUMNS,
  MEMBER_SELECT_COLUMNS,
  PAYMENT_SUMMARY_COLUMNS,
} from '@/types/database';

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!user.email_confirmed_at) {
      return NextResponse.json(
        { error: 'Please verify your email address before adding members.' },
        { status: 403 }
      );
    }

    const [{ data: gym, error: gymError }, { count, error: countError }] = await Promise.all([
      supabase
        .from('gyms')
        .select(GYM_SELECT_COLUMNS)
        .eq('id', user.id)
        .single(),
      supabase
        .from('members')
        .select('id', { count: 'exact', head: true })
        .eq('gym_id', user.id),
    ]);

    if (gymError || !gym) {
      return NextResponse.json({ error: 'Gym profile not found.' }, { status: 404 });
    }

    // 1. Check 30-day subscription lockout
    if (isGymSubscriptionLocked(gym)) {
      return NextResponse.json(
        {
          error: 'Your 30-day subscription has expired. Renew for ₹199 to continue.',
          code: 'SUBSCRIPTION_EXPIRED',
        },
        { status: 402 }
      );
    }

    // 2. Check 5-member free limit on server
    const isPro = hasActiveProSubscription(gym);
    if (!isPro) {
      if (countError) {
        return NextResponse.json(
          { error: 'Unable to check member limit.' },
          { status: 500 }
        );
      }

      if ((count ?? 0) >= FREE_MEMBER_LIMIT) {
        return NextResponse.json(
          {
            error:
              'Free plan limit of 5 members reached. Pay ₹199 for 30 days to unlock unlimited members.',
            code: 'FREE_LIMIT_REACHED',
          },
          { status: 402 }
        );
      }
    }

    // 3. Validate member payload
    const body = (await request.json()) as {
      name?: string;
      whatsapp_number?: string;
      address?: string;
      start_date?: string;
      plan_months?: number;
      amount_paid?: number;
      renewal_amount?: number;
    };

    const name = body.name?.trim() ?? '';
    const whatsappDigits = normalizeIndianPhone(body.whatsapp_number ?? '');
    const address = body.address?.trim() ?? '';
    const startDate = body.start_date?.trim() ?? '';
    const planMonths = Number(body.plan_months);
    const amountPaid = Number(body.amount_paid ?? 0);
    const renewalAmount = Number(body.renewal_amount ?? 0);

    if (!name || name.length < 2) {
      return NextResponse.json({ error: 'Member name is required.' }, { status: 400 });
    }
    if (!isValidIndianPhone(whatsappDigits)) {
      return NextResponse.json(
        { error: 'Please enter a valid 10-digit Indian WhatsApp number.' },
        { status: 400 }
      );
    }
    if (!Number.isInteger(planMonths) || planMonths < 1 || planMonths > 120) {
      return NextResponse.json(
        { error: 'Plan duration must be between 1 and 120 months.' },
        { status: 400 }
      );
    }
    if (!Number.isFinite(amountPaid) || amountPaid < 0) {
      return NextResponse.json(
        { error: 'Amount paid must be 0 or greater.' },
        { status: 400 }
      );
    }
    if (!Number.isFinite(renewalAmount) || renewalAmount < 0) {
      return NextResponse.json(
        { error: 'Next renewal amount must be 0 or greater.' },
        { status: 400 }
      );
    }

    let expiryDate: string;
    try {
      expiryDate = calculateMemberExpiry(startDate, planMonths);
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Invalid starting date.' },
        { status: 400 }
      );
    }

    const { data: insertedMember, error: insertError } = await supabase
      .from('members')
      .insert({
        gym_id: gym.id,
        name,
        whatsapp_number: whatsappDigits,
        address,
        start_date: startDate,
        plan_months: planMonths,
        expiry_date: expiryDate,
        amount_paid: amountPaid,
        renewal_amount: renewalAmount,
        is_active: true,
        is_archived: false,
      })
      .select(MEMBER_SELECT_COLUMNS)
      .single();

    if (insertError) {
      const msg = insertError.message || '';
      if (msg.includes('FREE_LIMIT_REACHED')) {
        return NextResponse.json(
          {
            error:
              'Free plan limit of 5 members reached. Pay ₹199 for 30 days to unlock unlimited members.',
            code: 'FREE_LIMIT_REACHED',
          },
          { status: 402 }
        );
      }
      if (msg.includes('SUBSCRIPTION_EXPIRED')) {
        return NextResponse.json(
          {
            error: 'Your 30-day subscription has expired. Renew for ₹199 to continue.',
            code: 'SUBSCRIPTION_EXPIRED',
          },
          { status: 402 }
        );
      }
      if (insertError.code === '23505') {
        return NextResponse.json(
          {
            error:
              'A member with this WhatsApp number already exists in your gym. Search their name or number to renew instead.',
          },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: insertError.message }, { status: 400 });
    }

    let paymentRecord = null;
    if (amountPaid > 0) {
      const { data: payData } = await supabase
        .from('member_payments')
        .insert({
          gym_id: gym.id,
          member_id: insertedMember.id,
          amount: amountPaid,
          plan_months: planMonths,
          payment_type: 'initial',
          paid_at: new Date().toISOString(),
        })
        .select(PAYMENT_SUMMARY_COLUMNS)
        .single();
      paymentRecord = payData ?? null;
    }

    revalidatePath('/dashboard');
    return NextResponse.json({ member: insertedMember, payment: paymentRecord }, { status: 201 });
  } catch (error) {
    console.error('Add member error:', error);
    return NextResponse.json(
      { error: 'Unexpected error while adding member.' },
      { status: 500 }
    );
  }
}
