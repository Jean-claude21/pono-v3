import type { Fault } from '@/platform/errors.ts';

/**
 * The same errors in the person's own tracker, GlitchTip or Sentry, when Pono gave `ERRORS_DSN`: one
 * request, no library. The message, the stack and the page go; never an address, an account or an IP.
 */
const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;

/** Where to send, read from the address the tracker gave; null when it is not one. */
export function trackerOf(dsn: string | undefined): { url: string; key: string } | null {
  if (!dsn || !URL.canParse(dsn)) return null;
  const { origin, pathname, username } = new URL(dsn);
  const at = pathname.lastIndexOf('/');
  const project = pathname.slice(at + 1);
  if (!username || !project) return null;
  return { url: `${origin}${pathname.slice(0, at)}/api/${project}/envelope/`, key: username };
}

/** The lines of a stack, the oldest first as trackers read them. */
export function framesOf(stack: string) {
  return stack
    .split('\n')
    .flatMap((line) => {
      const found = /^\s*(?:at\s+)?(?:(.*?)\s*[(@])?([^()@\s]*[^()\s]*?):(\d+):(\d+)\)?$/.exec(
        line,
      );
      if (!found?.[2]) return [];
      return [
        {
          function: found[1]?.trim() || '?',
          filename: found[2],
          lineno: Number(found[3]),
          colno: Number(found[4]),
          in_app: !/node_modules|^node:/.test(found[2]),
        },
      ];
    })
    .reverse();
}

export async function track(fault: Fault): Promise<void> {
  const tracker = trackerOf(process.env.ERRORS_DSN);
  if (!tracker) return;
  const id = crypto.randomUUID().replaceAll('-', '');
  const now = new Date().toISOString();
  const event = {
    event_id: id,
    timestamp: now,
    platform: 'node',
    level: 'error',
    environment: 'production',
    transaction: fault.path,
    exception: {
      values: [
        {
          type: /^(\w*Error)\b/.exec(fault.stack)?.[1] ?? 'Error',
          value: fault.message.replace(EMAIL, '[e-mail]'),
          stacktrace: { frames: framesOf(fault.stack) },
        },
      ],
    },
  };
  await fetch(`${tracker.url}?sentry_key=${tracker.key}&sentry_version=7`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-sentry-envelope' },
    body: [{ event_id: id, sent_at: now }, { type: 'event' }, event]
      .map((part) => JSON.stringify(part))
      .join('\n'),
    signal: AbortSignal.timeout(3000),
  }).catch(() => undefined);
}
