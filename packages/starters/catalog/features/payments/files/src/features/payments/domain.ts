import type { PaymentCheck } from '@/platform/payments.ts';

export interface Order {
  id: string;
  label: string;
  /** In the currency's smallest unit: cents of a euro, francs of a CFA franc. */
  amount: number;
  currency: string;
  email: string;
  name: string;
  status: 'pending' | 'paid';
}

export type Decision = { pay: true } | { pay: false; why: 'not_paid' | 'currency' | 'amount' };

/**
 * Whether a payment opened for this order pays it: paid at the provider, in the same currency, at
 * least the amount due. An order paid twice keeps both: money really taken is never left out.
 */
export function decide(payment: PaymentCheck, order: Order): Decision {
  if (!payment.paid) return { pay: false, why: 'not_paid' };
  if (order.currency !== payment.currency) return { pay: false, why: 'currency' };
  if (payment.amount < order.amount) return { pay: false, why: 'amount' };
  return { pay: true };
}
