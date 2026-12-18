import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { isGymSubscriptionLocked } from '@/lib/utils/gym';
import { GYM_SHIFT_SELECT_COLUMNS } from '@/types/database';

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
      start_time?: string;
      end_time?: string;
      notes?: string;
    };

    const name = body.name?.trim() ?? '';
    const startTime = body.start_time?.trim() ?? '';
    const endTime = body.end_time?.trim() ?? '';
    const notes = body.notes?.trim() ?? '';

    if (!name || name.length < 2) {
      return NextResponse.json({ error: 'Shift name is required.' }, { status: 400 });
    }
    if (!startTime || !endTime) {
      return NextResponse.json(
        { error: 'Start time and end time are required.' },
        { status: 400 }
      );
    }

    const { data: shift, error } = await supabase
      .from('gym_shifts')
      .insert({
        gym_id: gym.id,
        name,
        start_time: startTime,
        end_time: endTime,
        notes,
        is_active: true,
      })
      .select(GYM_SHIFT_SELECT_COLUMNS)
      .single();

    if (error || !shift) {
      return NextResponse.json(
        { error: error?.message || 'Unable to add shift.' },
        { status: 400 }
      );
    }

    return NextResponse.json({ shift }, { status: 201 });
  } catch (error) {
    console.error('Add shift error:', error);
    return NextResponse.json(
      { error: 'Unexpected error while adding shift.' },
      { status: 500 }
    );
  }
}
