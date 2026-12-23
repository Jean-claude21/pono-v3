import { createFileRoute } from '@tanstack/react-router';
import { faultOf, tell } from '@/platform/errors.ts';

const MAX = 4000;

/** What the browser met; only a page of this site may say it. */
export const Route = createFileRoute('/api/errors')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const site = request.headers.get('sec-fetch-site');
        const body = site && site !== 'same-origin' ? '' : await request.text();
        if (body && body.length <= MAX) {
          try {
            const { message, stack, path } = JSON.parse(body) as Record<string, unknown>;
            if (typeof message === 'string' && typeof path === 'string')
              await tell(faultOf({ message, stack }, path));
          } catch {
            // Not ours: nothing to tell.
          }
        }
        return new Response(null, { status: 204 });
      },
    },
  },
});
