import type { VerifiedPayment } from '@/platform/payments.ts';

export interface Order {
  id: string;
  label: string;
  amount: number;
  currency: string;
  email: string;
  name: string;
  status: 'pending' | 'paid';
}

export type Decision =
  | { pay: true }
  | {
      pay: false;
      why: 'not_success' | 'no_order' | 'unknown_order' | 'currency' | 'amount' | 'already_paid';
    };

/**
 * Whether a payment Moneroo verified pays this order: status success, our order in its metadata,
 * the same currency, at least the amount due. Nothing else counts.
 */
export function decide(payment: VerifiedPayment, order: Order | null): Decision {
  if (payment.status !== 'success') return { pay: false, why: 'not_success' };
  if (!payment.metadata.order) return { pay: false, why: 'no_order' };
  if (!order || order.id !== payment.metadata.order) return { pay: false, why: 'unknown_order' };
  if (order.currency !== payment.currency) return { pay: false, why: 'currency' };
  if (payment.amount < order.amount) return { pay: false, why: 'amount' };
  if (order.status === 'paid') return { pay: false, why: 'already_paid' };
  return { pay: true };
}

/** Moneroo wants a first and a last name: the last words of the name, or the name again. */
export function splitName(name: string): { firstName: string; lastName: string } {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const firstName = words[0] ?? '-';
  return { firstName, lastName: words.slice(1).join(' ') || firstName };
}
