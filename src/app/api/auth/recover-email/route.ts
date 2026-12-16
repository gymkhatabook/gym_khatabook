import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { isValidIndianPhone, maskEmail, normalizeIndianPhone } from '@/lib/utils/gym';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      whatsapp_number?: string;
    };

    const digits = normalizeIndianPhone(body.whatsapp_number ?? '');
    if (!isValidIndianPhone(digits)) {
      return NextResponse.json(
        { error: 'Please enter a valid 10-digit registered WhatsApp number.' },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const { data: gym, error } = await admin
      .from('gyms')
      .select('gym_name, email')
      .eq('whatsapp_number', digits)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: 'Unable to look up registered email right now.' },
        { status: 500 }
      );
    }

    if (!gym) {
      return NextResponse.json(
        { error: 'No gym account found for this WhatsApp number.' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      gymName: gym.gym_name,
      maskedEmail: maskEmail(gym.email),
    });
  } catch (error) {
    console.error('Recover email error:', error);
    return NextResponse.json(
      { error: 'Unexpected error while recovering Email ID.' },
      { status: 500 }
    );
  }
}
