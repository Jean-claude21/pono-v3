import type { Db } from '@/platform/db.ts';
import { checkPayment, paymentProvider } from '@/platform/payments.ts';
import { decide, type Order } from './domain.ts';

const FIELDS = 'id, label, amount, currency, email, name, status';
type OrderStatus = Order['status'];

/** A new order; the amount (smallest unit) and the currency come from the server's own prices. */
export async function createOrder(
  db: Db,
  input: { label: string; amount: number; currency: string; email: string; name: string },
): Promise<Order> {
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new Error('amount');
  const rows = await db.query<Order>(
    `insert into orders (label, amount, currency, email, name) values ($1, $2, $3, $4, $5)
     returning ${FIELDS}`,
    [input.label, input.amount, input.currency.toUpperCase(), input.email, input.name],
  );
  return rows[0]!;
}

export async function getOrder(db: Db, id: string): Promise<Order | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const rows = await db.query<Order>(`select ${FIELDS} from orders where id = $1`, [id]);
  return rows[0] ?? null;
}

/** Noted before the buyer leaves: only the payments opened here are ever asked about. */
export async function noteCheckout(
  db: Db,
  input: { id: string; provider: string; order: string },
): Promise<void> {
  await db.query('insert into checkouts (id, provider, order_id) values ($1, $2, $3)', [
    input.id,
    input.provider,
    input.order,
  ]);
}

/**
 * Confirms a payment opened here from what the provider says of it now, and records it once. The
 * order's status after it; `unknown` for one never opened here, `null` when the provider cannot say.
 */
export async function confirmPayment(
  db: Db,
  id: string,
  check: typeof checkPayment = checkPayment,
  provider: string | null = paymentProvider(),
): Promise<OrderStatus | 'unknown' | null> {
  const [checkout] = await db.query<{ order_id: string; status: OrderStatus; noted: boolean }>(
    `select c.order_id, o.status, exists (select 1 from payments p where p.provider_id = c.id) as noted
     from checkouts c join orders o on o.id = c.order_id where c.id = $1 and c.provider = $2`,
    [id, provider],
  );
  if (!checkout) return 'unknown';
  if (checkout.noted) return checkout.status;
  const payment = await check(id);
  if (!payment) return null;
  return db.transaction(async (tx) => {
    const [order] = await tx.query<Order>(`select ${FIELDS} from orders where id = $1 for update`, [
      checkout.order_id,
    ]);
    if (!order || !decide(payment, order).pay) return order?.status ?? 'unknown';
    // provider_id is the primary key: the same payment told twice inserts nothing.
    await tx.query(
      `insert into payments (provider_id, order_id, amount, currency) values ($1, $2, $3, $4)
       on conflict (provider_id) do nothing`,
      [id, order.id, payment.amount, payment.currency],
    );
    await tx.query(
      "update orders set status = 'paid', paid_at = now() where id = $1 and status = 'pending'",
      [order.id],
    );
    return 'paid';
  });
}

/** Asks about the last payments opened for an order: the buyer is back before the webhook. */
export async function confirmOrder(
  db: Db,
  order: string,
  check: typeof checkPayment = checkPayment,
  provider: string | null = paymentProvider(),
): Promise<void> {
  const rows = await db.query<{ id: string }>(
    'select id from checkouts where order_id = $1 order by created_at desc limit 3',
    [order],
  );
  for (const { id } of rows) if ((await confirmPayment(db, id, check, provider)) === 'paid') return;
}
