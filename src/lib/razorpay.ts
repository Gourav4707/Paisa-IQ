import { getEnv, isRazorpayConfigured, isRazorpayWebhookConfigured } from './env.ts';
import { verifyHmacSha256 } from './security.ts';

export type PaidPlanId = 'monthly' | 'annual';

export const BILLING_PLANS = {
  trial: {
    id: 'trial' as const,
    name: '7-Day Free Trial',
    amountPaise: 0,
    amountInr: 0,
    durationDays: 7,
  },
  monthly: {
    id: 'monthly' as const,
    name: 'Paisa IQ Pro Monthly',
    amountPaise: 9900, // ₹99.00
    amountInr: 99,
    durationDays: 30,
  },
  annual: {
    id: 'annual' as const,
    name: 'Paisa IQ Pro Annual',
    amountPaise: 79900, // ₹799.00
    amountInr: 799,
    durationDays: 365,
  },
} as const;

export interface RazorpayOrderResponse {
  id: string;
  amount: number;
  currency: string;
  status: string;
}

export function getBillingConfigStatus() {
  const configured = isRazorpayConfigured();
  return {
    configured,
    webhookConfigured: isRazorpayWebhookConfigured(),
    keyId: configured ? getEnv('RAZORPAY_KEY_ID') : null, // Public Razorpay Key ID only — never secret
    plans: {
      trial: BILLING_PLANS.trial,
      monthly: BILLING_PLANS.monthly,
      annual: BILLING_PLANS.annual,
    },
    message: configured
      ? 'Razorpay checkout is active.'
      : 'Razorpay provider credentials are pending. Start a free 7-day trial or check back once payments are enabled.',
  };
}

export async function createRazorpayOrder(params: {
  plan: PaidPlanId;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<RazorpayOrderResponse> {
  if (!isRazorpayConfigured()) {
    throw new Error('RAZORPAY_NOT_CONFIGURED');
  }

  const keyId = getEnv('RAZORPAY_KEY_ID');
  const keySecret = getEnv('RAZORPAY_KEY_SECRET');
  const planSpec = BILLING_PLANS[params.plan];
  const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: planSpec.amountPaise,
      currency: 'INR',
      receipt: params.receipt.slice(0, 40),
      notes: params.notes ?? {},
    }),
  });

  if (!response.ok) {
    const bodyText = await response.text().catch(() => '');
    console.error('Razorpay order creation failed:', response.status, bodyText);
    throw new Error('Unable to create Razorpay payment order.');
  }

  const data = (await response.json()) as RazorpayOrderResponse;
  return data;
}

export function verifyRazorpayPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const secret = getEnv('RAZORPAY_KEY_SECRET');
  if (!secret) return false;
  return verifyHmacSha256(`${params.orderId}|${params.paymentId}`, params.signature, secret);
}

export function verifyRazorpayWebhookSignature(
  rawBody: Buffer | string,
  signature: string,
): boolean {
  const secret = getEnv('RAZORPAY_WEBHOOK_SECRET');
  if (!secret) return false;
  return verifyHmacSha256(rawBody, signature, secret);
}
