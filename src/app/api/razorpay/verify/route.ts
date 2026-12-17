import crypto from 'crypto';
import { addDays } from 'date-fns';
import { NextResponse } from 'next/server';
import { createAdminClient, createServerSupabaseClient } from '@/lib/supabase/server';
import { PRO_PLAN_DURATION_DAYS } from '@/lib/utils/gym';
import { GYM_SELECT_COLUMNS } from '@/types/database';

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keySecret) {
      return NextResponse.json(
        { error: 'Razorpay key secret is not configured.' },
        { status: 500 }
      );
    }

    const body = (await request.json()) as {
      razorpay_order_id?: string;
      razorpay_payment_id?: string;
      razorpay_signature?: string;
    };

    const orderId = body.razorpay_order_id?.trim() ?? '';
    const paymentId = body.razorpay_payment_id?.trim() ?? '';
    const signature = body.razorpay_signature?.trim() ?? '';

    if (!orderId || !paymentId || !signature) {
      return NextResponse.json(
        { error: 'Missing Razorpay verification fields.' },
        { status: 400 }
      );
    }

    const expectedSignature = crypto
      .createHmac('sha256', keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    const sigBuffer = Buffer.from(signature, 'utf8');
    const expBuffer = Buffer.from(expectedSignature, 'utf8');
    if (
      sigBuffer.length !== expBuffer.length ||
      !crypto.timingSafeEqual(sigBuffer, expBuffer)
    ) {
      return NextResponse.json(
        { error: 'Invalid Razorpay payment signature.' },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const { data: orderRow, error: orderFetchError } = await admin
      .from('subscription_payments')
      .select('id, gym_id, status')
      .eq('razorpay_order_id', orderId)
      .eq('gym_id', user.id)
      .maybeSingle();

    if (orderFetchError || !orderRow) {
      return NextResponse.json(
        { error: 'Matching Razorpay order was not found for this gym.' },
        { status: 404 }
      );
    }

    const now = new Date();
    const newExpiryIso = addDays(now, PRO_PLAN_DURATION_DAYS).toISOString();

    if (orderRow.status !== 'captured') {
      const { error: paymentUpdateError } = await admin
        .from('subscription_payments')
        .update({
          razorpay_payment_id: paymentId,
          razorpay_signature: signature,
          status: 'captured',
          verified_via: 'client_verify',
          paid_at: now.toISOString(),
        })
        .eq('id', orderRow.id);

      if (paymentUpdateError) {
        return NextResponse.json(
          { error: 'Failed to update subscription payment record.' },
          { status: 500 }
        );
      }

      const { error: gymUpdateError } = await admin
        .from('gyms')
        .update({
          subscription_status: 'active',
          plan_expiry_date: newExpiryIso,
          razorpay_last_payment_id: paymentId,
        })
        .eq('id', user.id);

      if (gymUpdateError) {
        return NextResponse.json(
          { error: 'Payment verified, but failed to activate gym subscription.' },
          { status: 500 }
        );
      }
    }

    const { data: updatedGym } = await admin
      .from('gyms')
      .select(GYM_SELECT_COLUMNS)
      .eq('id', user.id)
      .single();

    return NextResponse.json({
      success: true,
      gym: updatedGym,
    });
  } catch (error) {
    console.error('Razorpay verify error:', error);
    return NextResponse.json(
      { error: 'Unexpected error verifying Razorpay payment.' },
      { status: 500 }
    );
  }
}
