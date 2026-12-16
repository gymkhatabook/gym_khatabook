import Razorpay from 'razorpay';
import { NextResponse } from 'next/server';
import { createAdminClient, createServerSupabaseClient } from '@/lib/supabase/server';
import { PRO_PLAN_PRICE_PAISE } from '@/lib/utils/gym';

export async function POST() {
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

    const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) {
      return NextResponse.json(
        { error: 'Razorpay is not configured on the server.' },
        { status: 500 }
      );
    }

    const admin = createAdminClient();
    const { data: gym, error: gymError } = await admin
      .from('gyms')
      .select('id, gym_name, owner_name, email, whatsapp_number')
      .eq('id', user.id)
      .single();

    if (gymError || !gym) {
      return NextResponse.json({ error: 'Gym profile not found.' }, { status: 404 });
    }

    const razorpay = new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    });

    const receipt = `gkb_${gym.id.slice(0, 8)}_${Date.now()}`.slice(0, 40);
    const order = await razorpay.orders.create({
      amount: PRO_PLAN_PRICE_PAISE,
      currency: 'INR',
      receipt,
      notes: {
        gym_id: gym.id,
        email: gym.email,
        plan: 'pro_30_days',
      },
    });

    const { error: insertOrderError } = await admin.from('subscription_payments').insert({
      gym_id: gym.id,
      razorpay_order_id: order.id,
      amount_paise: PRO_PLAN_PRICE_PAISE,
      currency: 'INR',
      status: 'created',
    });

    if (insertOrderError) {
      return NextResponse.json(
        { error: 'Unable to record Razorpay order.' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      orderId: order.id,
      amount: PRO_PLAN_PRICE_PAISE,
      currency: 'INR',
      keyId,
      gymName: gym.gym_name,
      ownerName: gym.owner_name,
      email: gym.email,
      whatsapp: gym.whatsapp_number,
    });
  } catch (error) {
    console.error('Razorpay create-order error:', error);
    return NextResponse.json(
      { error: 'Failed to create Razorpay payment order.' },
      { status: 500 }
    );
  }
}
