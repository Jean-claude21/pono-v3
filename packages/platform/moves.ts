import type { Context } from 'hono';
import { streamSSE } from 'hono/streaming';

/** Who looks at a thing right now, told in memory when it moves: never a question to the database. */
export interface Followers {
  follow: (id: string, tell: () => void) => () => void;
  moved: (id: string) => void;
}

export function createFollowers(): Followers {
  const listeners = new Map<string, Set<() => void>>();
  return {
    follow(id, tell) {
      const own = listeners.get(id) ?? new Set();
      listeners.set(id, own.add(tell));
      return () => {
        own.delete(tell);
        if (!own.size) listeners.delete(id);
      };
    },
    moved: (id) => listeners.get(id)?.forEach((tell) => tell()),
  };
}

const STREAM_MS = 30 * 60_000;
const STILL_MS = 15_000;

/** Says « moved » to a page each time, so that it reads again; « still » keeps the connection. */
export function streamMoves(c: Context, follow: (tell: () => void) => () => void): Response {
  return streamSSE(c, async (stream) => {
    let wake: (() => void) | undefined;
    let changed = false;
    let open = true;
    const stop = follow(() => {
      changed = true;
      wake?.();
    });
    stream.onAbort(() => {
      open = false;
      wake?.();
    });
    const until = Date.now() + STREAM_MS;
    while (open && Date.now() < until) {
      if (!changed) {
        let timer: NodeJS.Timeout | undefined;
        await new Promise<void>((resolve) => {
          wake = resolve;
          timer = setTimeout(resolve, STILL_MS);
        });
        clearTimeout(timer);
      }
      if (!open) break;
      const event = changed ? 'moved' : 'still';
      changed = false;
      await stream.writeSSE({ event, data: '1' });
    }
    stop();
  });
}
