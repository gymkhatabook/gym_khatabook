import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
  calculateMemberExpiry,
  isGymSubscriptionLocked,
  isValidIndianPhone,
  normalizeIndianPhone,
} from '@/lib/utils/gym';

type PatchAction =
  | 'renew'
  | 'deactivate'
  | 'activate'
  | 'archive'
  | 'unarchive'
  | 'mark_reminder_sent'
  | 'edit';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!user.email_confirmed_at) {
      return NextResponse.json({ error: 'Email verification required.' }, { status: 403 });
    }

    const { data: gym } = await supabase
      .from('gyms')
      .select('id, subscription_status, plan_expiry_date')
      .eq('id', user.id)
      .single();

    if (!gym) {
      return NextResponse.json({ error: 'Gym profile not found.' }, { status: 404 });
    }

    if (isGymSubscriptionLocked(gym)) {
      return NextResponse.json(
        {
          error: 'Your 30-day subscription has expired. Renew for ₹199 to continue.',
          code: 'SUBSCRIPTION_EXPIRED',
        },
        { status: 402 }
      );
    }

    const { id: memberId } = await context.params;
    const body = (await request.json()) as {
      action?: PatchAction;
      name?: string;
      whatsapp_number?: string;
      address?: string;
      start_date?: string;
      plan_months?: number;
      amount_paid?: number;
      renewal_amount?: number;
    };

    const action = body.action;
    if (!action) {
      return NextResponse.json({ error: 'Missing member action.' }, { status: 400 });
    }

    // Verify ownership
    const { data: existingMember, error: lookupError } = await supabase
      .from('members')
      .select('*')
      .eq('id', memberId)
      .eq('gym_id', gym.id)
      .single();

    if (lookupError || !existingMember) {
      return NextResponse.json({ error: 'Member not found.' }, { status: 404 });
    }

    if (action === 'mark_reminder_sent') {
      const { data: updated, error } = await supabase
        .from('members')
        .update({ last_reminder_sent_at: new Date().toISOString() })
        .eq('id', memberId)
        .eq('gym_id', gym.id)
        .select('*')
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ member: updated });
    }

    if (action === 'deactivate') {
      const { data: updated, error } = await supabase
        .from('members')
        .update({ is_active: false })
        .eq('id', memberId)
        .eq('gym_id', gym.id)
        .select('*')
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ member: updated });
    }

    if (action === 'activate') {
      const { data: updated, error } = await supabase
        .from('members')
        .update({ is_active: true, is_archived: false, archived_at: null })
        .eq('id', memberId)
        .eq('gym_id', gym.id)
        .select('*')
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ member: updated });
    }

    if (action === 'archive') {
      const { data: updated, error } = await supabase
        .from('members')
        .update({
          is_archived: true,
          is_active: false,
          archived_at: new Date().toISOString(),
        })
        .eq('id', memberId)
        .eq('gym_id', gym.id)
        .select('*')
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ member: updated });
    }

    if (action === 'unarchive') {
      const { data: updated, error } = await supabase
        .from('members')
        .update({
          is_archived: false,
          archived_at: null,
          is_active: true,
        })
        .eq('id', memberId)
        .eq('gym_id', gym.id)
        .select('*')
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ member: updated });
    }

    if (action === 'edit') {
      const name = body.name?.trim() ?? existingMember.name;
      const whatsappDigits = normalizeIndianPhone(
        body.whatsapp_number ?? existingMember.whatsapp_number
      );
      const address = body.address?.trim() ?? existingMember.address;
      const renewalAmount = Number(
        body.renewal_amount ?? existingMember.renewal_amount
      );

      if (!name || name.length < 2) {
        return NextResponse.json({ error: 'Valid member name is required.' }, { status: 400 });
      }
      if (!isValidIndianPhone(whatsappDigits)) {
        return NextResponse.json(
          { error: 'Valid 10-digit Indian WhatsApp number is required.' },
          { status: 400 }
        );
      }
      if (!Number.isFinite(renewalAmount) || renewalAmount < 0) {
        return NextResponse.json(
          { error: 'Next renewal amount must be 0 or greater.' },
          { status: 400 }
        );
      }

      const { data: updated, error } = await supabase
        .from('members')
        .update({
          name,
          whatsapp_number: whatsappDigits,
          address,
          renewal_amount: renewalAmount,
        })
        .eq('id', memberId)
        .eq('gym_id', gym.id)
        .select('*')
        .single();

      if (error) {
        if (error.code === '23505') {
          return NextResponse.json(
            { error: 'Another member in your gym already uses this WhatsApp number.' },
            { status: 409 }
          );
        }
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      return NextResponse.json({ member: updated });
    }

    if (action === 'renew') {
      const startDate = body.start_date?.trim() ?? '';
      const planMonths = Number(body.plan_months);
      const amountPaid = Number(body.amount_paid ?? 0);
      const renewalAmount = Number(
        body.renewal_amount ?? existingMember.renewal_amount
      );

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
          { error: err instanceof Error ? err.message : 'Invalid renewal start date.' },
          { status: 400 }
        );
      }

      const { data: updated, error } = await supabase
        .from('members')
        .update({
          start_date: startDate,
          plan_months: planMonths,
          expiry_date: expiryDate,
          amount_paid: amountPaid,
          renewal_amount: renewalAmount,
          is_active: true,
          is_archived: false,
          archived_at: null,
          last_reminder_sent_at: null,
        })
        .eq('id', memberId)
        .eq('gym_id', gym.id)
        .select('*')
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }

      let paymentRecord = null;
      if (amountPaid > 0) {
        const { data: payData } = await supabase
          .from('member_payments')
          .insert({
            gym_id: gym.id,
            member_id: memberId,
            amount: amountPaid,
            plan_months: planMonths,
            payment_type: 'renewal',
            paid_at: new Date().toISOString(),
          })
          .select('*')
          .single();
        paymentRecord = payData ?? null;
      }

      return NextResponse.json({ member: updated, payment: paymentRecord });
    }

    return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
  } catch (error) {
    console.error('Update member error:', error);
    return NextResponse.json(
      { error: 'Unexpected error updating member.' },
      { status: 500 }
    );
  }
}
