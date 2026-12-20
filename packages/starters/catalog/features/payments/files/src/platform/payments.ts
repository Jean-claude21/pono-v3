/**
 * Payments through Moneroo (ready feature « payments »): hosted checkout (mobile money and cards),
 * signed webhook, every payment verified again with Moneroo before it counts. The keys are the
 * person's own, never written in code: `MONEROO_SECRET_KEY`, `MONEROO_WEBHOOK_SECRET`.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

const API = 'https://api.moneroo.io/v1';
type Env = Record<string, string | undefined>;

export interface Checkout {
  amount: number;
  currency: string;
  description: string;
  returnUrl: string;
  customer: { email: string; firstName: string; lastName: string };
  /** Our own references, given back by Moneroo when it verifies the payment. */
  metadata: Record<string, string>;
}

export type CheckoutResult =
  { ok: true; id: string; url: string } | { ok: false; reason: 'not_configured' | 'refused' };

/** Opens a hosted checkout; the buyer is sent to `url`. Never handles a card or a PIN. */
export async function startCheckout(
  checkout: Checkout,
  env: Env = process.env,
  send: typeof fetch = fetch,
): Promise<CheckoutResult> {
  const key = env.MONEROO_SECRET_KEY;
  if (!key) return { ok: false, reason: 'not_configured' };
  const response = await send(`${API}/payments/initialize`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${key}`,
      'content-type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify({
      amount: checkout.amount,
      currency: checkout.currency,
      description: checkout.description,
      return_url: checkout.returnUrl,
      customer: {
        email: checkout.customer.email,
        first_name: checkout.customer.firstName,
        last_name: checkout.customer.lastName,
      },
      metadata: checkout.metadata,
    }),
  }).catch(() => null);
  if (!response?.ok) return { ok: false, reason: 'refused' };
  const body = (await response.json().catch(() => null)) as {
    data?: { id?: string; checkout_url?: string };
  } | null;
  const id = body?.data?.id;
  const url = body?.data?.checkout_url;
  return id && url ? { ok: true, id, url } : { ok: false, reason: 'refused' };
}

export interface VerifiedPayment {
  id: string;
  status: string;
  amount: number;
  currency: string;
  metadata: Record<string, string>;
}

/** What Moneroo itself says of a payment: the only answer to trust. `null` if it cannot say. */
export async function verifyPayment(
  id: string,
  env: Env = process.env,
  send: typeof fetch = fetch,
): Promise<VerifiedPayment | null> {
  const key = env.MONEROO_SECRET_KEY;
  if (!key || !id) return null;
  const response = await send(`${API}/payments/${encodeURIComponent(id)}/verify`, {
    headers: { authorization: `Bearer ${key}`, accept: 'application/json' },
  }).catch(() => null);
  if (!response?.ok) return null;
  const body = (await response.json().catch(() => null)) as {
    data?: {
      id?: string;
      status?: string;
      amount?: number;
      currency?: string | { code?: string };
      metadata?: Record<string, string> | null;
    };
  } | null;
  const data = body?.data;
  if (!data?.id || !data.status) return null;
  return {
    id: data.id,
    status: data.status,
    amount: Number(data.amount ?? 0),
    currency: (typeof data.currency === 'string' ? data.currency : data.currency?.code) ?? '',
    metadata: data.metadata ?? {},
  };
}

/** `X-Moneroo-Signature` = HMAC-SHA256 of the raw body with the webhook secret, in hex. */
export function signed(raw: string, header: string | null | undefined, secret: string | undefined) {
  if (!header || !secret) return false;
  const expected = Buffer.from(createHmac('sha256', secret).update(raw).digest('hex'));
  const given = Buffer.from(header.trim().toLowerCase());
  return expected.length === given.length && timingSafeEqual(expected, given);
}
