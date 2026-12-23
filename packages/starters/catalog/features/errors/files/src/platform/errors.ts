import { track } from '@/platform/tracker.ts';

/**
 * Tells Pono about the errors people meet (ready feature « errors »), so that a repair is proposed, and
 * the person's own tracker when there is one. Pono gives the addresses to the live site only; without
 * them nothing is sent. What goes:
 * the message, the first lines of the stack and the page, never what the person typed.
 */
export interface Fault {
  message: string;
  stack: string;
  /** The page or the address that failed, without its parameters. */
  path: string;
}

const QUIET = 10 * 60_000;
const AT_ONCE = 20;
const told = new Map<string, number>();

/** The same fault is told once in ten minutes, and at most twenty different ones. */
export function mayTell(fault: Fault, now = Date.now()): boolean {
  for (const [key, at] of told) if (now - at > QUIET) told.delete(key);
  const key = `${fault.path} ${fault.message}`;
  if (told.has(key) || told.size >= AT_ONCE) return false;
  told.set(key, now);
  return true;
}

/** What can be told of anything thrown; null when there is nothing to repair in the application. */
export function faultOf(error: unknown, address: string): Fault | null {
  const { message, stack } = (error ?? {}) as { message?: unknown; stack?: unknown };
  // A redirect, a refusal or a page not found is thrown on purpose, and is no error.
  if (error && typeof error === 'object' && typeof message !== 'string') return null;
  const said = typeof message === 'string' && message ? message : String(error);
  return {
    message: said.slice(0, 300),
    stack:
      typeof stack === 'string' ? stack.split('\n').slice(0, 12).join('\n').slice(0, 2000) : '',
    path: new URL(address, 'http://localhost').pathname.slice(0, 200),
  };
}

/** Never throws, never lasts: telling an error must not make a second one. */
export async function tell(fault: Fault | null): Promise<void> {
  const { PONO_SIGNALS_URL, PONO_SIGNALS_TOKEN, ERRORS_DSN } = process.env;
  if (!fault || !((PONO_SIGNALS_URL && PONO_SIGNALS_TOKEN) || ERRORS_DSN) || !mayTell(fault))
    return;
  await Promise.all([tellPono(fault, PONO_SIGNALS_URL, PONO_SIGNALS_TOKEN), track(fault)]);
}

async function tellPono(fault: Fault, url?: string, pass?: string): Promise<void> {
  if (!url || !pass) return;
  await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${pass}` },
    body: JSON.stringify(fault),
    signal: AbortSignal.timeout(3000),
  }).catch(() => undefined);
}
