import crypto from 'crypto';
import { addDays } from 'date-fns';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { PRO_PLAN_DURATION_DAYS } from '@/lib/utils/gym';

interface RazorpayWebhookPayload {
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
        status?: string;
        notes?: {
          gym_id?: string;
        };
      };
    };
    order?: {
      entity?: {
        id?: string;
        notes?: {
          gym_id?: string;
        };
      };
    };
  };
}

export async function POST(request: Request) {
  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!webhookSecret) {
      return NextResponse.json(
        { error: 'Razorpay webhook secret is not configured.' },
        { status: 500 }
      );
    }

    const signature = request.headers.get('x-razorpay-signature') ?? '';
    const rawBody = await request.text();

    const expectedSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawBody)
      .digest('hex');

    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expectedSignature, 'utf8');

    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return NextResponse.json({ error: 'Invalid webhook signature.' }, { status: 400 });
    }

    const eventBody = JSON.parse(rawBody) as RazorpayWebhookPayload;
    const eventName = eventBody.event ?? '';

    if (eventName !== 'payment.captured' && eventName !== 'order.paid') {
      return NextResponse.json({ received: true, ignored: eventName });
    }

    const paymentEntity = eventBody.payload?.payment?.entity;
    const orderEntity = eventBody.payload?.order?.entity;
    const orderId = paymentEntity?.order_id ?? orderEntity?.id ?? '';
    const paymentId = paymentEntity?.id ?? '';

    if (!orderId) {
      return NextResponse.json({ received: true, skipped: 'missing_order_id' });
    }

    const admin = createAdminClient();
    const { data: orderRow } = await admin
      .from('subscription_payments')
      .select('id, gym_id, status')
      .eq('razorpay_order_id', orderId)
      .maybeSingle();

    const gymId =
      orderRow?.gym_id ??
      paymentEntity?.notes?.gym_id ??
      orderEntity?.notes?.gym_id ??
      null;

    if (!gymId) {
      return NextResponse.json({ received: true, skipped: 'unknown_gym' });
    }

    if (orderRow?.status === 'captured') {
      return NextResponse.json({ received: true, alreadyCaptured: true });
    }

    const now = new Date();
    const newExpiryIso = addDays(now, PRO_PLAN_DURATION_DAYS).toISOString();

    if (orderRow) {
      await admin
        .from('subscription_payments')
        .update({
          razorpay_payment_id: paymentId || null,
          status: 'captured',
          verified_via: 'webhook',
          paid_at: now.toISOString(),
        })
        .eq('id', orderRow.id);
    } else {
      await admin.from('subscription_payments').insert({
        gym_id: gymId,
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId || null,
        status: 'captured',
        verified_via: 'webhook',
        paid_at: now.toISOString(),
      });
    }

    await admin
      .from('gyms')
      .update({
        subscription_status: 'active',
        plan_expiry_date: newExpiryIso,
        razorpay_last_payment_id: paymentId || null,
      })
      .eq('id', gymId);

    return NextResponse.json({ received: true, activated: true });
  } catch (error) {
    console.error('Razorpay webhook error:', error);
    return NextResponse.json({ error: 'Webhook processing error.' }, { status: 500 });
  }
}
