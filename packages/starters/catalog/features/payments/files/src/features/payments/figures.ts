import { db, type Queryable } from '@/platform/db.ts';
import type { Figure, Period } from '@/platform/figures.ts';
import { unitsIn } from '@/platform/payments.ts';

/** The orders paid over a period, by the day of the payment, and what they brought (smallest unit) in one currency. */
export async function paidOver(
  on: Queryable,
  { from, to }: Period,
  currency?: string,
): Promise<{ orders: number; amount: number }> {
  const rows = await on.query<{ orders: number; amount: number }>(
    `select count(distinct order_id)::int as orders, coalesce(sum(amount), 0)::float8 as amount
     from payments where created_at >= $1 and created_at < $2 and ($3::text is null or currency = $3)`,
    [from, to, currency ?? null],
  );
  return rows[0]!;
}

export const paidOrders: Figure = {
  key: 'paid_orders',
  name: { fr: 'Commandes payées', en: 'Paid orders' },
  unit: 'count',
  better: 'up',
  read: async (period) => (await paidOver(db(), period)).orders,
};

/** One figure per currency the application sells in: amounts of two currencies are never added. */
export const takenIn = (currency: string): Figure => ({
  key: `taken_${currency.toLowerCase()}`,
  name: { fr: `Argent encaissé (${currency})`, en: `Money taken (${currency})` },
  unit: 'money',
  currency,
  better: 'up',
  read: async (period) => (await paidOver(db(), period, currency)).amount / unitsIn(currency),
});
