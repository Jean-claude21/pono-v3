import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { testDb } from '../src/platform/db.ts';
import { paidOver } from '../src/features/payments/figures.ts';
import {
  checkPayment,
  paymentIn,
  startCheckout,
  unitsIn,
  type PaymentCheck,
} from '../src/platform/payments.ts';
import { decide, type Order } from '../src/features/payments/domain.ts';
import {
  confirmOrder,
  confirmPayment,
  createOrder,
  getOrder,
  noteCheckout,
} from '../src/features/payments/store.ts';

const order: Order = {
  id: '00000000-0000-4000-8000-000000000001',
  label: 'Atelier',
  amount: 5000,
  currency: 'XOF',
  email: 'ada@example.org',
  name: 'Ada Lovelace',
  status: 'pending',
};
const paid = (over: Partial<PaymentCheck> = {}): PaymentCheck => ({
  paid: true,
  amount: 5000,
  currency: 'XOF',
  ...over,
});
const checkout = {
  amount: 5000,
  currency: 'XOF',
  description: 'Atelier',
  returnUrl: 'https://site.example/payments/return?order=1',
  customer: { email: 'ada@example.org', name: ' Ada  Lovelace ' },
  order: order.id,
};

/** One provider's answers, and what was asked of it. */
function provider(answer: (url: string) => unknown) {
  const calls: { url: string; body: string; headers: Record<string, string> }[] = [];
  const send = (async (url: string, init?: RequestInit) => {
    calls.push({
      url,
      body: String(init?.body ?? ''),
      headers: init?.headers as Record<string, string>,
    });
    return Response.json(answer(url));
  }) as typeof fetch;
  return { send, calls };
}
const MONEROO = { PAYMENT_WITH: 'moneroo', PAYMENT_SECRET_KEY: 'k' };
const STRIPE = { PAYMENT_WITH: 'stripe', PAYMENT_SECRET_KEY: 'k' };

describe('payments', () => {
  it('counts a payment only when the provider says it is paid, in full, in the right currency', () => {
    expect(decide(paid(), order)).toEqual({ pay: true });
    expect(decide(paid({ paid: false }), order)).toMatchObject({ why: 'not_paid' });
    expect(decide(paid({ currency: 'EUR' }), order)).toMatchObject({ why: 'currency' });
    expect(decide(paid({ amount: 4999 }), order)).toMatchObject({ why: 'amount' });
    // Paid twice, for real: both are kept.
    expect(decide(paid(), { ...order, status: 'paid' })).toEqual({ pay: true });
    expect(['XOF', 'EUR', 'KWD'].map(unitsIn)).toEqual([1, 100, 1000]);
  });

  it('opens nothing without an account, or with a provider it does not know', async () => {
    const { send, calls } = provider(() => ({}));
    for (const env of [{}, { PAYMENT_WITH: 'moneroo' }, { ...MONEROO, PAYMENT_WITH: 'toString' }])
      expect(await startCheckout(checkout, env, send)).toEqual({
        ok: false,
        reason: 'not_configured',
      });
    expect(calls).toHaveLength(0);
  });

  it('pays with Moneroo: amounts in its unit, what it confirms in ours', async () => {
    const { send, calls } = provider((url) =>
      url.endsWith('/verify')
        ? { data: { id: 'py_1', status: 'success', amount: 12.5, currency: { code: 'USD' } } }
        : { data: { id: 'py_1', checkout_url: 'https://checkout.example/py_1' } },
    );
    const usd = { ...checkout, amount: 1250, currency: 'USD' };
    expect(await startCheckout(usd, MONEROO, send)).toEqual({
      ok: true,
      provider: 'moneroo',
      id: 'py_1',
      url: 'https://checkout.example/py_1',
    });
    expect(JSON.parse(calls[0]!.body)).toMatchObject({
      amount: 12.5,
      customer: { first_name: 'Ada', last_name: 'Lovelace' },
      metadata: { order: order.id },
    });
    expect(await checkPayment('py_1', MONEROO, send)).toEqual({
      paid: true,
      amount: 1250,
      currency: 'USD',
    });
    expect(paymentIn('{"event":"payment.success","data":{"id":"py_1"}}', MONEROO)).toBe('py_1');
  });

  it('pays with Stripe, by the same calls', async () => {
    const { send, calls } = provider((url) =>
      url.endsWith('/sessions')
        ? { id: 'cs_1', url: 'https://checkout.example/cs_1' }
        : { payment_status: 'paid', amount_total: 50000, currency: 'ugx' },
    );
    expect(await startCheckout(checkout, STRIPE, send)).toMatchObject({ ok: true, id: 'cs_1' });
    const sent = Object.fromEntries(new URLSearchParams(calls[0]!.body));
    expect(sent).toMatchObject({
      mode: 'payment',
      'line_items[0][price_data][unit_amount]': '5000',
      'line_items[0][price_data][currency]': 'xof',
      client_reference_id: order.id,
    });
    expect(calls[0]!.headers['content-type']).toBe('application/x-www-form-urlencoded');
    // Stripe writes shillings with two decimals they do not have.
    expect(await checkPayment('cs_1', STRIPE, send)).toEqual({
      paid: true,
      amount: 500,
      currency: 'UGX',
    });
    const event = '{"type":"checkout.session.completed","data":{"object":{"id":"cs_1"}}}';
    expect(paymentIn(event, STRIPE)).toBe('cs_1');
  });

  it('reads nothing from a call that names no payment', () => {
    for (const raw of ['', 'null', '[]', '{"data":{"id":5}}', '{"data":{"id":"../x"}}'])
      expect(paymentIn(raw, MONEROO), raw).toBeNull();
    expect(paymentIn('{"data":{"id":"py_1"}}', {})).toBeNull();
  });

  it('says nothing when the provider cannot answer', async () => {
    const down = (async () => new Response('no', { status: 500 })) as typeof fetch;
    expect(await checkPayment('py_1', MONEROO, down)).toBeNull();
    expect(await startCheckout(checkout, STRIPE, down)).toEqual({ ok: false, reason: 'refused' });
  });
});

describe.skipIf(!process.env.TEST_DATABASE_URL)('payments, on a real Postgres', () => {
  let db: Awaited<ReturnType<typeof testDb>>;
  beforeAll(async () => {
    db = await testDb();
  });
  afterAll(async () => {
    await db?.drop();
  });

  it('marks the order paid once, from payments opened here only', async () => {
    const made = await createOrder(db!, {
      label: 'Atelier',
      amount: 5000,
      currency: 'xof',
      email: 'ada@example.org',
      name: 'Ada',
    });
    expect(made).toMatchObject({ currency: 'XOF', status: 'pending' });
    let asked = 0;
    const says = (answer: PaymentCheck | null) => async () => {
      asked += 1;
      return answer;
    };
    // Never opened here: the provider is not even asked.
    expect(await confirmPayment(db!, 'py_invented', says(paid()), 'moneroo')).toBe('unknown');
    expect(asked).toBe(0);
    for (const id of ['py_1', 'py_2'])
      await noteCheckout(db!, { id, provider: 'moneroo', order: made.id });
    // Opened at another provider than the one in use now.
    expect(await confirmPayment(db!, 'py_1', says(paid()), 'stripe')).toBe('unknown');
    expect(await confirmPayment(db!, 'py_1', says(null), 'moneroo')).toBeNull();
    expect(await confirmPayment(db!, 'py_1', says(paid({ amount: 10 })), 'moneroo')).toBe(
      'pending',
    );
    await confirmOrder(db!, made.id, says(paid({ paid: false })), 'moneroo');
    expect((await getOrder(db!, made.id))!.status).toBe('pending');

    expect(await confirmPayment(db!, 'py_1', says(paid()), 'moneroo')).toBe('paid');
    asked = 0;
    expect(await confirmPayment(db!, 'py_1', says(paid()), 'moneroo')).toBe('paid');
    expect(asked).toBe(0);
    // The buyer paid the other page too: money really taken is noted.
    expect(await confirmPayment(db!, 'py_2', says(paid()), 'moneroo')).toBe('paid');
    const rows = await db!.query('select provider_id from payments order by provider_id');
    expect(rows).toEqual([{ provider_id: 'py_1' }, { provider_id: 'py_2' }]);
    const [after] = await db!.query<{ paid_at: Date | null }>('select paid_at from orders');
    expect(after!.paid_at).toBeInstanceOf(Date);

    // The figures: what was paid in the period, one currency at a time.
    const day = 86_400_000;
    const last = { from: new Date(Date.now() - day), to: new Date(Date.now() + day) };
    expect(await paidOver(db!, last)).toEqual({ orders: 1, amount: 10000 });
    expect(await paidOver(db!, last, 'EUR')).toEqual({ orders: 0, amount: 0 });
    const before = { from: new Date(Date.now() - 2 * day), to: last.from };
    expect(await paidOver(db!, before)).toEqual({ orders: 0, amount: 0 });
  });
});
