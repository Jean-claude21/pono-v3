import { createServerFn } from '@tanstack/react-start';
import { getRequestUrl } from '@tanstack/react-start/server';
import { db } from '@/platform/db.ts';
import { startCheckout } from '@/platform/payments.ts';
import { splitName } from './domain.ts';
import { confirmPayment, getOrder } from './store.ts';

export type PayAnswer =
  | { ok: true; url: string }
  | { ok: false; reason: 'unknown_order' | 'already_paid' | 'not_configured' | 'refused' };

/** Opens Moneroo's checkout for an order created by the server (`createOrder`). */
export const payOrder = createServerFn({ method: 'POST' })
  .validator((input: unknown) => String((input as { order?: unknown } | null)?.order ?? ''))
  .handler(async ({ data }): Promise<PayAnswer> => {
    const order = await getOrder(db(), data);
    if (!order) return { ok: false, reason: 'unknown_order' };
    if (order.status === 'paid') return { ok: false, reason: 'already_paid' };
    const origin =
      process.env.APP_URL ?? getRequestUrl({ xForwardedHost: true, xForwardedProto: true }).origin;
    const started = await startCheckout({
      amount: order.amount,
      currency: order.currency,
      description: order.label,
      returnUrl: `${origin}/payments/return?order=${order.id}`,
      customer: { email: order.email, ...splitName(order.name) },
      metadata: { order: order.id },
    });
    return started.ok ? { ok: true, url: started.url } : { ok: false, reason: started.reason };
  });

export type OrderState = 'paid' | 'pending' | 'unknown';

/**
 * The return page asks this. Moneroo adds `paymentId` to the return address; the payment is then
 * verified with Moneroo (never trusted from the address) and recorded once, as the webhook does.
 */
export const orderState = createServerFn({ method: 'GET' })
  .validator((input: unknown) => input as { order: string; paymentId?: string })
  .handler(async ({ data }): Promise<{ state: OrderState; label?: string }> => {
    const order = await getOrder(db(), String(data.order ?? ''));
    if (!order) return { state: 'unknown' };
    if (order.status === 'pending' && data.paymentId)
      await confirmPayment(db(), String(data.paymentId)).catch(() => null);
    const now = await getOrder(db(), order.id);
    return { state: now?.status ?? 'pending', label: order.label };
  });
