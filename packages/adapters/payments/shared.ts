export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;
export type Mode = 'test' | 'live';
export interface Access {
  /** The real key, then the one for tests, on two lines; either may be empty. */
  key: string;
  address: string | null;
}

export type Code = 'tool_key_refused' | 'tool_key_limited' | 'tool_key_mode' | 'tool_unreachable';
export const problem = (code: Code, status = 0) =>
  Object.assign(new Error(`payment tool: ${code} (HTTP ${status})`), { code, status });

/** What an answer other than a success means, for the person. */
export const refusal = (status: number) =>
  problem(
    status === 401 ? 'tool_key_refused' : status === 403 ? 'tool_key_limited' : 'tool_unreachable',
    status,
  );

/** The keys given, each checked to be of the mode it was given for. */
export function keysOf({ key }: Access, modeOf: (key: string) => Mode | null) {
  const [live = '', test = ''] = key.split('\n').map((k) => k.trim());
  const keys = (
    [
      ['test', test],
      ['live', live],
    ] as const
  ).filter(([, k]) => k);
  for (const [mode, k] of keys) {
    const real = modeOf(k);
    if (!real) throw problem('tool_key_refused');
    if (real !== mode) throw problem('tool_key_mode');
  }
  return keys.map(([mode, k]) => ({ mode, key: k }));
}

/** One place: the account. What each version of the application receives (`GIVES` in the tools). */
export const ACCOUNT = { id: 'account', name: '' };
export function given(provider: string, host: string, keys: { mode: Mode; key: string }[]) {
  const key = (mode: Mode) => keys.find((k) => k.mode === mode)?.key;
  const by = (value: (k: string) => string) => ({
    ...(key('test') ? { development: value(key('test')!) } : {}),
    ...(key('live') ? { production: value(key('live')!) } : {}),
  });
  return { provider: { value: by(() => provider) }, key: { value: by((k) => k), host } };
}
