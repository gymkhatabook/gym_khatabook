import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { isGymSubscriptionLocked } from '@/lib/utils/gym';
import { GYM_SHIFT_SELECT_COLUMNS } from '@/types/database';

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
      start_time?: string;
      end_time?: string;
      notes?: string;
      is_active?: boolean;
    };

    const [{ data: gym }, { data: existing }] = await Promise.all([
      supabase
        .from('gyms')
        .select('id, subscription_status, plan_expiry_date')
        .eq('id', user.id)
        .single(),
      supabase
        .from('gym_shifts')
        .select(GYM_SHIFT_SELECT_COLUMNS)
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
      return NextResponse.json({ error: 'Shift not found.' }, { status: 404 });
    }

    const nextName = body.name !== undefined ? body.name.trim() : existing.name;
    const nextStart =
      body.start_time !== undefined ? body.start_time.trim() : existing.start_time;
    const nextEnd =
      body.end_time !== undefined ? body.end_time.trim() : existing.end_time;
    const nextNotes = body.notes !== undefined ? body.notes.trim() : existing.notes;
    const nextActive =
      body.is_active !== undefined ? Boolean(body.is_active) : existing.is_active;

    if (!nextName || nextName.length < 2) {
      return NextResponse.json({ error: 'Shift name is required.' }, { status: 400 });
    }
    if (!nextStart || !nextEnd) {
      return NextResponse.json(
        { error: 'Start time and end time are required.' },
        { status: 400 }
      );
    }

    const { data: shift, error } = await supabase
      .from('gym_shifts')
      .update({
        name: nextName,
        start_time: nextStart,
        end_time: nextEnd,
        notes: nextNotes,
        is_active: nextActive,
      })
      .eq('id', id)
      .eq('gym_id', user.id)
      .select(GYM_SHIFT_SELECT_COLUMNS)
      .single();

    if (error || !shift) {
      return NextResponse.json(
        { error: error?.message || 'Failed to update shift.' },
        { status: 400 }
      );
    }

    return NextResponse.json({ shift });
  } catch (error) {
    console.error('Update shift error:', error);
    return NextResponse.json(
      { error: 'Unexpected error updating shift.' },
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
      .from('gym_shifts')
      .delete()
      .eq('id', id)
      .eq('gym_id', user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete shift error:', error);
    return NextResponse.json(
      { error: 'Unexpected error removing shift.' },
      { status: 500 }
    );
  }
}
