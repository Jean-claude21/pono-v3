/**
 * Payments (ready feature « payments »): hosted checkout at the provider the person chose in Pono, and
 * every payment asked again there before it counts. Nothing else in the application knows which one.
 * `PAYMENT_WITH` and `PAYMENT_SECRET_KEY` come from Pono: pretend money for the test version, real
 * money online. Another provider is one more entry in `PROVIDERS`.
 */
type Env = Record<string, string | undefined>;

export interface Checkout {
  /** In the currency's smallest unit: 1250 is 12.50 EUR, 1250 XOF is 1250 francs. */
  amount: number;
  currency: string;
  description: string;
  returnUrl: string;
  customer: { email: string; name: string };
  /** Our own order, shown to the seller at the provider. */
  order: string;
}
export interface PaymentCheck {
  paid: boolean;
  /** What was really paid, in the smallest unit. */
  amount: number;
  currency: string;
}
export type CheckoutResult =
  | { ok: true; provider: string; id: string; url: string }
  | { ok: false; reason: 'not_configured' | 'refused' };

const WHOLE = new Set(
  'BIF CLP DJF GNF ISK JPY KMF KRW MGA PYG RWF UGX VND VUV XAF XOF XPF'.split(' '),
);
const THOUSANDTHS = new Set('BHD IQD JOD KWD LYD OMR TND'.split(' '));
/** How many of its smallest unit make one of a currency. */
export const unitsIn = (currency: string): number =>
  WHOLE.has(currency) ? 1 : THOUSANDTHS.has(currency) ? 1000 : 100;

type Ask = (
  path: string,
  init?: { form?: Record<string, string>; json?: unknown },
) => Promise<unknown>;
interface Provider {
  api: string;
  open(ask: Ask, checkout: Checkout): Promise<{ id?: string; url?: string }>;
  /** What the provider itself says of a payment: the only answer to trust. */
  check(ask: Ask, id: string): Promise<PaymentCheck>;
  /** The payment a call to our webhook is about. Nothing else in it is believed. */
  about(event: unknown): unknown;
}

const PROVIDERS: Record<string, Provider> = {
  moneroo: {
    api: 'https://api.moneroo.io/v1',
    async open(ask, { amount, currency, description, returnUrl, customer, order }) {
      const [first = '-', ...rest] = customer.name.trim().split(/\s+/).filter(Boolean);
      const said = (await ask('/payments/initialize', {
        json: {
          amount: amount / unitsIn(currency),
          currency,
          description,
          return_url: returnUrl,
          customer: {
            email: customer.email,
            first_name: first,
            last_name: rest.join(' ') || first,
          },
          metadata: { order },
        },
      })) as { data?: { id?: string; checkout_url?: string } };
      return { id: said.data?.id, url: said.data?.checkout_url };
    },
    async check(ask, id) {
      const { data } = (await ask(`/payments/${encodeURIComponent(id)}/verify`)) as {
        data: { status: string; amount: number; currency: string | { code: string } };
      };
      const currency = typeof data.currency === 'string' ? data.currency : data.currency.code;
      return {
        paid: data.status === 'success',
        amount: Math.round(Number(data.amount) * unitsIn(currency)),
        currency,
      };
    },
    about: (event) => (event as { data?: { id?: unknown } })?.data?.id,
  },
  stripe: {
    api: 'https://api.stripe.com/v1',
    async open(ask, { amount, currency, description, returnUrl, customer, order }) {
      const said = (await ask('/checkout/sessions', {
        form: {
          mode: 'payment',
          'line_items[0][quantity]': '1',
          'line_items[0][price_data][currency]': currency.toLowerCase(),
          'line_items[0][price_data][unit_amount]': String(amount * stripeUnit(currency)),
          'line_items[0][price_data][product_data][name]': description,
          customer_email: customer.email,
          client_reference_id: order,
          'metadata[order]': order,
          success_url: returnUrl,
          cancel_url: returnUrl,
        },
      })) as { id?: string; url?: string };
      return said;
    },
    async check(ask, id) {
      const said = (await ask(`/checkout/sessions/${encodeURIComponent(id)}`)) as {
        payment_status: string;
        amount_total: number;
        currency: string;
      };
      const currency = said.currency.toUpperCase();
      return {
        paid: said.payment_status === 'paid',
        amount: said.amount_total / stripeUnit(currency),
        currency,
      };
    },
    about: (event) => (event as { data?: { object?: { id?: unknown } } })?.data?.object?.id,
  },
};
/** Stripe still writes these two with two decimals. */
const stripeUnit = (currency: string) => (currency === 'ISK' || currency === 'UGX' ? 100 : 1);

function chosen(env: Env, send: typeof fetch) {
  const name = env.PAYMENT_WITH ?? '';
  const provider = Object.hasOwn(PROVIDERS, name) ? PROVIDERS[name] : undefined;
  const key = env.PAYMENT_SECRET_KEY;
  if (!provider || !key) return null;
  const ask: Ask = async (path, { form, json } = {}) => {
    const body = form ? new URLSearchParams(form).toString() : json ? JSON.stringify(json) : null;
    const response = await send(provider.api + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        authorization: `Bearer ${key}`,
        accept: 'application/json',
        ...(body
          ? { 'content-type': form ? 'application/x-www-form-urlencoded' : 'application/json' }
          : {}),
      },
      ...(body ? { body } : {}),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`payment provider: HTTP ${response.status}`);
    return response.json();
  };
  return { name, provider, ask };
}

/** The provider in use, for the payments already opened there. */
export const paymentProvider = (env: Env = process.env) => env.PAYMENT_WITH ?? null;

/** Opens a hosted checkout; the buyer is sent to `url`. Never handles a card or a PIN. */
export async function startCheckout(
  checkout: Checkout,
  env: Env = process.env,
  send: typeof fetch = fetch,
): Promise<CheckoutResult> {
  const with_ = chosen(env, send);
  if (!with_) return { ok: false, reason: 'not_configured' };
  const made = await with_.provider.open(with_.ask, checkout).catch(() => null);
  return made?.id && made.url
    ? { ok: true, provider: with_.name, id: made.id, url: made.url }
    : { ok: false, reason: 'refused' };
}

/** What the provider says of a payment; `null` when it cannot say. */
export async function checkPayment(
  id: string,
  env: Env = process.env,
  send: typeof fetch = fetch,
): Promise<PaymentCheck | null> {
  const with_ = chosen(env, send);
  const said = await with_?.provider.check(with_.ask, id).catch(() => null);
  return said && Number.isInteger(said.amount) && said.currency ? said : null;
}

/** The payment a webhook call is about, whatever the provider; `null` when it names none. */
export function paymentIn(raw: string, env: Env = process.env): string | null {
  try {
    const name = env.PAYMENT_WITH ?? '';
    const id = Object.hasOwn(PROVIDERS, name) ? PROVIDERS[name]!.about(JSON.parse(raw)) : null;
    return typeof id === 'string' && /^[\w-]{1,200}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}
