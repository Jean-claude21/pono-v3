import { ACCOUNT, given, keysOf, refusal, type Access, type Fetch, type Mode } from './shared.ts';

const HOST = 'api.moneroo.io';
/** Test keys say it; nothing marks a real one. */
const modeOf = (key: string): Mode => (/^(pvk_sandbox|test)_/.test(key) ? 'test' : 'live');

/**
 * Moneroo as a tool: implements the tools' ToolHost. Its webhooks are made in its dashboard only, so
 * it has no `bell`: the person adds the address Pono gives.
 */
export function monerooTool(options: { fetch?: Fetch } = {}) {
  const fetcher: Fetch = options.fetch ?? ((input, init) => fetch(input, init));
  return {
    id: 'moneroo',
    name: 'Moneroo',
    categories: ['payment'] as const,
    selfHosted: false,
    testKey: true,
    keyPage: 'https://app.moneroo.io',
    async probe(access: Access) {
      const keys = keysOf(access, modeOf);
      for (const { key } of keys) {
        // No page of the account to read: an unknown payment is « not found » for a good key only.
        const { status } = await fetcher(`https://${HOST}/v1/payments/pono-check/verify`, {
          headers: { authorization: `Bearer ${key}`, accept: 'application/json' },
        });
        if (status !== 404 && status !== 200) throw refusal(status);
      }
      return { identity: '', places: [ACCOUNT], modes: keys.map((k) => k.mode) };
    },
    opens: {
      payment: {
        holdsKey: true,
        async open(access: Access) {
          return {
            values: given('moneroo', HOST, keysOf(access, modeOf)),
            page: 'https://app.moneroo.io',
          };
        },
      },
    },
  };
}
