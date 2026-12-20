import type { Db } from '@/platform/db.ts';
import { verifyPayment } from '@/platform/payments.ts';
import { decide, type Order } from './domain.ts';

const FIELDS = 'id, label, amount, currency, email, name, status';

/** A new order; the amount and the currency come from the server's own prices. */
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

/**
 * Confirms a payment from what Moneroo says of it (webhook or return page): verified again, then
 * recorded once. Returns the order's status after it, or `null` when Moneroo cannot say.
 */
export async function confirmPayment(
  db: Db,
  paymentId: string,
  verify: typeof verifyPayment = verifyPayment,
): Promise<'paid' | 'pending' | null> {
  const payment = await verify(paymentId);
  if (!payment) return null;
  const orderId = payment.metadata.order ?? '';
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return 'pending';
  return db.transaction(async (tx) => {
    const rows = await tx.query<Order>(`select ${FIELDS} from orders where id = $1 for update`, [
      orderId,
    ]);
    const order = rows[0] ?? null;
    const decision = decide(payment, order);
    if (!decision.pay) return order?.status === 'paid' ? 'paid' : 'pending';
    // provider_id is the primary key: a second delivery of the same payment inserts nothing.
    const inserted = await tx.query(
      `insert into payments (provider_id, order_id, amount, currency) values ($1, $2, $3, $4)
       on conflict (provider_id) do nothing returning provider_id`,
      [payment.id, orderId, payment.amount, payment.currency],
    );
    if (inserted.length)
      await tx.query("update orders set status = 'paid', paid_at = now() where id = $1", [orderId]);
    return 'paid';
  });
}
