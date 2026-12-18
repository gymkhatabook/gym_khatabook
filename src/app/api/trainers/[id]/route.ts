import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
  isGymSubscriptionLocked,
  isValidIndianPhone,
  normalizeIndianPhone,
} from '@/lib/utils/gym';
import { TRAINER_SELECT_COLUMNS } from '@/types/database';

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

    const { id } = await context.params;
    const body = (await request.json()) as {
      name?: string;
      phone?: string;
      specialization?: string;
      shift_timing?: string;
      salary?: number | string | null;
      optional_details?: string | null;
      is_active?: boolean;
    };

    const [{ data: gym }, { data: existing }] = await Promise.all([
      supabase
        .from('gyms')
        .select('id, subscription_status, plan_expiry_date')
        .eq('id', user.id)
        .single(),
      supabase
        .from('trainers')
        .select(TRAINER_SELECT_COLUMNS)
        .eq('id', id)
        .eq('gym_id', user.id)
        .single(),
    ]);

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
    if (!existing) {
      return NextResponse.json({ error: 'Trainer not found.' }, { status: 404 });
    }

    const nextName = body.name !== undefined ? body.name.trim() : existing.name;
    const nextPhone =
      body.phone !== undefined ? normalizeIndianPhone(body.phone) : existing.phone;
    const nextSpec =
      body.specialization !== undefined
        ? body.specialization.trim()
        : existing.specialization;
    const nextShift =
      body.shift_timing !== undefined ? body.shift_timing.trim() : existing.shift_timing;
    const nextActive =
      body.is_active !== undefined ? Boolean(body.is_active) : existing.is_active;

    let nextSalary: number | null = existing.salary;
    if (body.salary !== undefined) {
      if (body.salary === null || String(body.salary).trim() === '') {
        nextSalary = null;
      } else {
        const parsed = Number(body.salary);
        if (!Number.isFinite(parsed) || parsed < 0) {
          return NextResponse.json(
            { error: 'Please enter a valid non-negative salary amount.' },
            { status: 400 }
          );
        }
        nextSalary = Math.round(parsed * 100) / 100;
      }
    }

    let nextOptionalDetails: string | null = existing.optional_details;
    if (body.optional_details !== undefined) {
      const trimmedOptional =
        typeof body.optional_details === 'string' ? body.optional_details.trim() : '';
      nextOptionalDetails = trimmedOptional ? trimmedOptional : null;
    }

    if (!nextName || nextName.length < 2) {
      return NextResponse.json({ error: 'Trainer name is required.' }, { status: 400 });
    }
    if (!isValidIndianPhone(nextPhone)) {
      return NextResponse.json(
        { error: 'Please enter a valid 10-digit Indian phone number.' },
        { status: 400 }
      );
    }

    const { data: trainer, error } = await supabase
      .from('trainers')
      .update({
        name: nextName,
        phone: nextPhone,
        specialization: nextSpec,
        shift_timing: nextShift,
        salary: nextSalary,
        optional_details: nextOptionalDetails,
        is_active: nextActive,
      })
      .eq('id', id)
      .eq('gym_id', user.id)
      .select(TRAINER_SELECT_COLUMNS)
      .single();

    if (error || !trainer) {
      return NextResponse.json(
        { error: error?.message || 'Failed to update trainer.' },
        { status: 400 }
      );
    }

    revalidatePath('/dashboard');
    return NextResponse.json({ trainer });
  } catch (error) {
    console.error('Update trainer error:', error);
    return NextResponse.json(
      { error: 'Unexpected error updating trainer.' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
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

    const { id } = await context.params;
    const { error } = await supabase
      .from('trainers')
      .delete()
      .eq('id', id)
      .eq('gym_id', user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    revalidatePath('/dashboard');
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete trainer error:', error);
    return NextResponse.json(
      { error: 'Unexpected error removing trainer.' },
      { status: 500 }
    );
  }
}
