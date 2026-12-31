export const KINDS = ['problem', 'idea', 'liked'] as const;
export type Kind = (typeof KINDS)[number];
export interface Said {
  kind: Kind;
  words: string;
  /** Where it was said, without its parameters. */
  page: string;
}

/** What the form gives, checked; null when there is nothing to keep. A robot fills the hidden field. */
export function checkFeedback(input: unknown): Said | null {
  const data = (input ?? {}) as Record<string, unknown>;
  const kind = KINDS.find((one) => one === data.kind);
  const words = typeof data.words === 'string' ? data.words.trim() : '';
  const page = typeof data.page === 'string' ? data.page.split(/[?#]/)[0]! : '';
  if (!kind || data.website || words.length < 3 || words.length > 2000) return null;
  return { kind, words, page: page.startsWith('/') ? page.slice(0, 200) : '/' };
}

const MINUTE = 60_000;
export const PER_MINUTE = 10;

/** At most ten a minute for the whole application: nobody is told from another to count them. */
export function createGate() {
  let since = 0;
  let count = 0;
  return (now = Date.now()): boolean => {
    if (now - since >= MINUTE) [since, count] = [now, 0];
    count += 1;
    return count <= PER_MINUTE;
  };
}
