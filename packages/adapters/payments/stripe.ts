import {
  ACCOUNT,
  given,
  keysOf,
  problem,
  refusal,
  type Access,
  type Fetch,
  type Mode,
} from './shared.ts';

const HOST = 'api.stripe.com';
const modeOf = (key: string) =>
  (/^(?:sk|rk)_(test|live)_/.exec(key)?.[1] as Mode | undefined) ?? null;
/** What tells the application a payment moved; it asks Stripe itself what is true. */
const EVENTS = ['checkout.session.completed', 'checkout.session.async_payment_succeeded'];
const MODE = { development: 'test', production: 'live' } as const;
type Scope = keyof typeof MODE;

/** Stripe as a tool: implements the tools' ToolHost. A restricted key is enough, and better. */
export function stripeTool(options: { fetch?: Fetch } = {}) {
  const fetcher: Fetch = options.fetch ?? ((input, init) => fetch(input, init));
  async function ask<T>(
    key: string,
    method: string,
    path: string,
    form?: [string, string][],
  ): Promise<T> {
    const response = await fetcher(`https://${HOST}/v1/${path}`, {
      method,
      headers: {
        authorization: `Bearer ${key}`,
        ...(form ? { 'content-type': 'application/x-www-form-urlencoded' } : {}),
      },
      ...(form ? { body: new URLSearchParams(form).toString() } : {}),
    });
    if (!response.ok) throw refusal(response.status);
    return (await response.json().catch(() => {
      throw problem('tool_unreachable', response.status);
    })) as T;
  }
  const keyFor = (access: Access, scope: Scope) => {
    const found = keysOf(access, modeOf).find((k) => k.mode === MODE[scope]);
    if (!found) throw problem('tool_key_mode');
    return found.key;
  };

  return {
    id: 'stripe',
    name: 'Stripe',
    categories: ['payment'] as const,
    selfHosted: false,
    testKey: true,
    keyPage: 'https://dashboard.stripe.com/apikeys',
    async probe(access: Access) {
      const keys = keysOf(access, modeOf);
      let identity = '';
      for (const { key } of keys) {
        const page = await ask<{ data?: unknown }>(key, 'GET', 'checkout/sessions?limit=1');
        if (!Array.isArray(page.data)) throw problem('tool_unreachable', 200);
        // A restricted key may not read whose account it is: nothing to say then.
        identity ||= await ask<{
          settings?: { dashboard?: { display_name?: string | null } };
        }>(key, 'GET', 'account')
          .then((a) => a.settings?.dashboard?.display_name ?? '')
          .catch(() => '');
      }
      return { identity, places: [ACCOUNT], modes: keys.map((k) => k.mode) };
    },
    opens: {
      payment: {
        holdsKey: true,
        async open(access: Access) {
          return {
            values: given('stripe', HOST, keysOf(access, modeOf)),
            page: 'https://dashboard.stripe.com/payments',
          };
        },
        bell: {
          async set(access: Access, { scope, url }: { scope: Scope; url: string }) {
            const { id } = await ask<{ id?: string }>(
              keyFor(access, scope),
              'POST',
              'webhook_endpoints',
              [
                ['url', url],
                ['description', 'Pono'],
                ...EVENTS.map((event): [string, string] => ['enabled_events[]', event]),
              ],
            );
            if (!id) throw problem('tool_unreachable', 200);
            return id;
          },
          async remove(access: Access, { scope, id }: { scope: Scope; id: string }) {
            await ask(
              keyFor(access, scope),
              'DELETE',
              `webhook_endpoints/${encodeURIComponent(id)}`,
            ).catch((error: unknown) => {
              if ((error as { status?: number }).status !== 404) throw error;
            });
          },
        },
      },
    },
  };
}
