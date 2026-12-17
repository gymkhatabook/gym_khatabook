import { NextResponse } from 'next/server';
import { createAdminClient, createServerSupabaseClient } from '@/lib/supabase/server';
import { getSuperAdminSessionFromCookies } from '@/lib/auth/superAdminSession';
import {
  isSuperAdminEmail,
  isValidIndianPhone,
  normalizeIndianPhone,
} from '@/lib/utils/gym';
import type { SubscriptionStatus } from '@/types/database';

const ALLOWED_STATUSES: SubscriptionStatus[] = ['free', 'active', 'expired', 'suspended'];

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const adminSession = await getSuperAdminSessionFromCookies();
    if (!adminSession) {
      const supabase = await createServerSupabaseClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user || !isSuperAdminEmail(user.email)) {
        return NextResponse.json(
          { error: 'Unauthorized: Super Admin access required.' },
          { status: 403 }
        );
      }
    }

    const { id } = await context.params;
    const body = (await request.json()) as {
      gym_name?: string;
      owner_name?: string;
      whatsapp_number?: string;
      full_address?: string;
      email?: string;
      subscription_status?: SubscriptionStatus;
      plan_expiry_date?: string | null;
    };

    const gymName = body.gym_name?.trim() ?? '';
    const ownerName = body.owner_name?.trim() ?? '';
    const whatsappDigits = normalizeIndianPhone(body.whatsapp_number ?? '');
    const fullAddress = body.full_address?.trim() ?? '';
    const email = (body.email?.trim() ?? '').toLowerCase();
    const subscriptionStatus = body.subscription_status;

    if (!gymName || !ownerName || !fullAddress || !email) {
      return NextResponse.json(
        { error: 'Gym name, owner name, address, and email are required.' },
        { status: 400 }
      );
    }
    if (!isValidIndianPhone(whatsappDigits)) {
      return NextResponse.json(
        { error: 'Owner WhatsApp number must be a valid 10-digit Indian number.' },
        { status: 400 }
      );
    }
    if (!subscriptionStatus || !ALLOWED_STATUSES.includes(subscriptionStatus)) {
      return NextResponse.json(
        { error: 'Invalid subscription status.' },
        { status: 400 }
      );
    }

    let normalizedExpiry: string | null = null;
    if (body.plan_expiry_date && body.plan_expiry_date.trim() !== '') {
      const parsedDate = new Date(body.plan_expiry_date);
      if (Number.isNaN(parsedDate.getTime())) {
        return NextResponse.json({ error: 'Invalid expiry date format.' }, { status: 400 });
      }
      normalizedExpiry = parsedDate.toISOString();
    }

    const admin = createAdminClient();

    // Check existing gym row
    const { data: existingGym, error: fetchError } = await admin
      .from('gyms')
      .select('id, email')
      .eq('id', id)
      .maybeSingle();

    if (fetchError || !existingGym) {
      return NextResponse.json({ error: 'Gym account not found.' }, { status: 404 });
    }

    // Check duplicate email or whatsapp belonging to another gym
    const { data: dupEmail } = await admin
      .from('gyms')
      .select('id')
      .ilike('email', email)
      .neq('id', id)
      .maybeSingle();

    if (dupEmail) {
      return NextResponse.json(
        { error: 'Another gym is already registered with this Email ID.' },
        { status: 409 }
      );
    }

    const { data: dupPhone } = await admin
      .from('gyms')
      .select('id')
      .eq('whatsapp_number', whatsappDigits)
      .neq('id', id)
      .maybeSingle();

    if (dupPhone) {
      return NextResponse.json(
        { error: 'Another gym is already registered with this WhatsApp number.' },
        { status: 409 }
      );
    }

    // Sync Supabase Auth email if changed
    if (existingGym.email.toLowerCase() !== email) {
      const { error: authUpdateError } = await admin.auth.admin.updateUserById(id, {
        email,
        email_confirm: true,
      });
      if (authUpdateError) {
        return NextResponse.json(
          { error: `Could not update login email: ${authUpdateError.message}` },
          { status: 400 }
        );
      }
    }

    const { data: updatedGym, error: updateError } = await admin
      .from('gyms')
      .update({
        gym_name: gymName,
        owner_name: ownerName,
        whatsapp_number: whatsappDigits,
        full_address: fullAddress,
        email,
        subscription_status: subscriptionStatus,
        plan_expiry_date: normalizedExpiry,
      })
      .eq('id', id)
      .select(
        'id, gym_name, owner_name, whatsapp_number, full_address, email, subscription_status, plan_expiry_date, created_at'
      )
      .single();

    if (updateError || !updatedGym) {
      return NextResponse.json(
        { error: updateError?.message ?? 'Failed to update gym details.' },
        { status: 500 }
      );
    }

    // Privacy-preserving count ONLY (never fetch member rows or revenue)
    const { count } = await admin
      .from('members')
      .select('id', { count: 'exact', head: true })
      .eq('gym_id', id);

    return NextResponse.json({
      gym: {
        ...updatedGym,
        total_member_count: count ?? 0,
      },
    });
  } catch (error) {
    console.error('Super Admin PATCH gym error:', error);
    return NextResponse.json(
      { error: 'Unexpected error updating gym profile.' },
      { status: 500 }
    );
  }
}
