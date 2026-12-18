import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
  isGymSubscriptionLocked,
  isValidIndianPhone,
  normalizeIndianPhone,
} from '@/lib/utils/gym';
import { TRAINER_SELECT_COLUMNS } from '@/types/database';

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

    const body = (await request.json()) as {
      name?: string;
      phone?: string;
      specialization?: string;
      shift_timing?: string;
      salary?: number | string | null;
      optional_details?: string | null;
    };

    const name = body.name?.trim() ?? '';
    const phoneDigits = normalizeIndianPhone(body.phone ?? '');
    const specialization = body.specialization?.trim() ?? '';
    const shiftTiming = body.shift_timing?.trim() ?? '';
    const rawSalary = body.salary;
    const optionalDetailsRaw =
      typeof body.optional_details === 'string' ? body.optional_details.trim() : '';
    const optionalDetails = optionalDetailsRaw ? optionalDetailsRaw : null;

    let salaryValue: number | null = null;
    if (
      rawSalary !== undefined &&
      rawSalary !== null &&
      String(rawSalary).trim() !== ''
    ) {
      const parsed = Number(rawSalary);
      if (!Number.isFinite(parsed) || parsed < 0) {
        return NextResponse.json(
          { error: 'Please enter a valid non-negative salary amount.' },
          { status: 400 }
        );
      }
      salaryValue = Math.round(parsed * 100) / 100;
    }

    if (!name || name.length < 2) {
      return NextResponse.json({ error: 'Trainer name is required.' }, { status: 400 });
    }
    if (!isValidIndianPhone(phoneDigits)) {
      return NextResponse.json(
        { error: 'Please enter a valid 10-digit Indian phone number.' },
        { status: 400 }
      );
    }

    const { data: trainer, error } = await supabase
      .from('trainers')
      .insert({
        gym_id: gym.id,
        name,
        phone: phoneDigits,
        specialization,
        shift_timing: shiftTiming,
        salary: salaryValue,
        optional_details: optionalDetails,
        is_active: true,
      })
      .select(TRAINER_SELECT_COLUMNS)
      .single();

    if (error || !trainer) {
      return NextResponse.json(
        { error: error?.message || 'Unable to add trainer.' },
        { status: 400 }
      );
    }

    revalidatePath('/dashboard');
    return NextResponse.json({ trainer }, { status: 201 });
  } catch (error) {
    console.error('Add trainer error:', error);
    return NextResponse.json(
      { error: 'Unexpected error while adding trainer.' },
      { status: 500 }
    );
  }
}
