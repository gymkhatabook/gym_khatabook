import { NextResponse } from 'next/server';
import { createAdminClient, createServerSupabaseClient } from '@/lib/supabase/server';
import { isValidIndianPhone, normalizeIndianPhone } from '@/lib/utils/gym';
import { GYM_SELECT_COLUMNS } from '@/types/database';

export async function PATCH(request: Request) {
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

    const body = (await request.json()) as {
      gym_name?: string;
      owner_name?: string;
      whatsapp_number?: string;
      full_address?: string;
      email?: string;
    };

    const gymName = body.gym_name?.trim() ?? '';
    const ownerName = body.owner_name?.trim() ?? '';
    const whatsappDigits = normalizeIndianPhone(body.whatsapp_number ?? '');
    const fullAddress = body.full_address?.trim() ?? '';

    if (!gymName || gymName.length < 2) {
      return NextResponse.json({ error: 'Please enter a valid Gym Name.' }, { status: 400 });
    }
    if (!ownerName || ownerName.length < 2) {
      return NextResponse.json({ error: 'Please enter a valid Owner Name.' }, { status: 400 });
    }
    if (!isValidIndianPhone(whatsappDigits)) {
      return NextResponse.json(
        { error: 'Please enter a valid 10-digit Indian WhatsApp number.' },
        { status: 400 }
      );
    }
    if (!fullAddress || fullAddress.length < 6) {
      return NextResponse.json(
        { error: 'Please enter your Full Address including Pincode.' },
        { status: 400 }
      );
    }

    const admin = createAdminClient();

    // Check current gym & WhatsApp uniqueness in parallel (email is permanently locked)
    const [{ data: dupPhone }, { data: currentGym }] = await Promise.all([
      admin
        .from('gyms')
        .select('id')
        .eq('whatsapp_number', whatsappDigits)
        .neq('id', user.id)
        .maybeSingle(),
      admin.from('gyms').select('id, email').eq('id', user.id).maybeSingle(),
    ]);

    if (!currentGym) {
      return NextResponse.json({ error: 'Gym profile not found.' }, { status: 404 });
    }

    // Reject attempts to overwrite registered Email ID from account settings
    if (
      typeof body.email === 'string' &&
      body.email.trim() !== '' &&
      body.email.trim().toLowerCase() !== currentGym.email.toLowerCase()
    ) {
      return NextResponse.json(
        { error: 'Registered Email ID cannot be changed.' },
        { status: 403 }
      );
    }

    if (dupPhone) {
      return NextResponse.json(
        { error: 'Another gym is already registered with this WhatsApp number.' },
        { status: 409 }
      );
    }

    const { data: updatedGym, error: updateErr } = await admin
      .from('gyms')
      .update({
        gym_name: gymName,
        owner_name: ownerName,
        whatsapp_number: whatsappDigits,
        full_address: fullAddress,
      })
      .eq('id', user.id)
      .select(GYM_SELECT_COLUMNS)
      .single();

    if (updateErr || !updatedGym) {
      return NextResponse.json(
        { error: updateErr?.message || 'Failed to save gym details.' },
        { status: 500 }
      );
    }

    return NextResponse.json({ gym: updatedGym });
  } catch (error) {
    console.error('Update gym profile error:', error);
    return NextResponse.json(
      { error: 'Unexpected error updating gym details.' },
      { status: 500 }
    );
  }
}
