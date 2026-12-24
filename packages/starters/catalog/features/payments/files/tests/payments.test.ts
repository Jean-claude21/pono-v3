import { createHmac } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { testDb } from '../src/platform/db.ts';
import { paidOver } from '../src/features/payments/figures.ts';
import {
  signed,
  startCheckout,
  verifyPayment,
  type VerifiedPayment,
} from '../src/platform/payments.ts';
import { decide, splitName, type Order } from '../src/features/payments/domain.ts';
import { confirmPayment, createOrder } from '../src/features/payments/store.ts';

const order: Order = {
  id: '00000000-0000-4000-8000-000000000001',
  label: 'Atelier',
  amount: 5000,
  currency: 'XOF',
  email: 'ada@example.org',
  name: 'Ada Lovelace',
  status: 'pending',
};
const paid = (over: Partial<VerifiedPayment> = {}): VerifiedPayment => ({
  id: 'py_1',
  status: 'success',
  amount: 5000,
  currency: 'XOF',
  metadata: { order: order.id },
  ...over,
});

describe('payments', () => {
  it('accepts only a correct signature of the raw body', () => {
    const raw = '{"event":"payment.success","data":{"id":"py_1"}}';
    const good = createHmac('sha256', 'whsec').update(raw).digest('hex');
    expect(signed(raw, good, 'whsec')).toBe(true);
    expect(signed(raw, good.toUpperCase(), 'whsec')).toBe(true);
    expect(signed(`${raw} `, good, 'whsec')).toBe(false);
    expect(signed(raw, good, 'other')).toBe(false);
    expect(signed(raw, null, 'whsec')).toBe(false);
    expect(signed(raw, good, undefined)).toBe(false);
  });

  it('counts a payment only when Moneroo verified the right order, currency and amount', () => {
    expect(decide(paid(), order)).toEqual({ pay: true });
    expect(decide(paid({ status: 'pending' }), order)).toMatchObject({ why: 'not_success' });
    expect(decide(paid({ metadata: {} }), order)).toMatchObject({ why: 'no_order' });
    expect(decide(paid(), null)).toMatchObject({ why: 'unknown_order' });
    expect(decide(paid({ currency: 'EUR' }), order)).toMatchObject({ why: 'currency' });
    expect(decide(paid({ amount: 4999 }), order)).toMatchObject({ why: 'amount' });
    expect(decide(paid(), { ...order, status: 'paid' })).toMatchObject({ why: 'already_paid' });
    expect(splitName(' Ada  Lovelace ')).toEqual({ firstName: 'Ada', lastName: 'Lovelace' });
    expect(splitName('Ada')).toEqual({ firstName: 'Ada', lastName: 'Ada' });
  });

  it('opens a checkout only with the key, and reads what Moneroo verified', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const fake = (async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return new Response(
        JSON.stringify(
          url.endsWith('/verify')
            ? {
                data: {
                  id: 'py_1',
                  status: 'success',
                  amount: 5000,
                  currency: { code: 'XOF' },
                  metadata: { order: order.id },
                },
              }
            : { data: { id: 'py_1', checkout_url: 'https://checkout.example/py_1' } },
        ),
        { status: 200 },
      );
    }) as typeof fetch;
    const checkout = {
      amount: 5000,
      currency: 'XOF',
      description: 'Atelier',
      returnUrl: 'https://site.example/payments/return?order=1',
      customer: { email: 'ada@example.org', firstName: 'Ada', lastName: 'Lovelace' },
      metadata: { order: order.id },
    };
    expect(await startCheckout(checkout, {}, fake)).toEqual({
      ok: false,
      reason: 'not_configured',
    });
    expect(calls).toHaveLength(0);
    expect(await startCheckout(checkout, { MONEROO_SECRET_KEY: 'k' }, fake)).toEqual({
      ok: true,
      id: 'py_1',
      url: 'https://checkout.example/py_1',
    });
    expect(JSON.parse(String(calls[0]!.init!.body))).toMatchObject({
      amount: 5000,
      customer: { first_name: 'Ada' },
    });
    expect(await verifyPayment('py_1', { MONEROO_SECRET_KEY: 'k' }, fake)).toEqual(paid());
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

  it('marks the order paid once, and never on a wrong amount', async () => {
    const created = await createOrder(db!, {
      label: 'Atelier',
      amount: 5000,
      currency: 'xof',
      email: 'ada@example.org',
      name: 'Ada',
    });
    expect(created).toMatchObject({ currency: 'XOF', status: 'pending' });

    const short = async () => paid({ id: 'py_short', amount: 10, metadata: { order: created.id } });
    expect(await confirmPayment(db!, 'py_short', short)).toBe('pending');

    const good = async () => paid({ id: 'py_good', metadata: { order: created.id } });
    expect(await confirmPayment(db!, 'py_good', good)).toBe('paid');
    expect(await confirmPayment(db!, 'py_good', good)).toBe('paid');
    const rows = await db!.query<{ provider_id: string }>('select provider_id from payments');
    expect(rows).toEqual([{ provider_id: 'py_good' }]);
    const [after] = await db!.query<{ status: string; paid_at: Date | null }>(
      'select status, paid_at from orders',
    );
    expect(after).toMatchObject({ status: 'paid' });
    expect(after!.paid_at).toBeInstanceOf(Date);

    expect(await confirmPayment(db!, 'nothing', async () => null)).toBeNull();

    // The figures: what was paid in the period, one currency at a time.
    const day = 86_400_000;
    const last = { from: new Date(Date.now() - day), to: new Date(Date.now() + day) };
    expect(await paidOver(db!, last)).toEqual({ orders: 1, amount: 5000 });
    expect(await paidOver(db!, last, 'XOF')).toEqual({ orders: 1, amount: 5000 });
    expect(await paidOver(db!, last, 'EUR')).toEqual({ orders: 0, amount: 0 });
    const before = { from: new Date(Date.now() - 2 * day), to: last.from };
    expect(await paidOver(db!, before)).toEqual({ orders: 0, amount: 0 });
  });
});
