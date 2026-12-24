import { createFileRoute } from '@tanstack/react-router';
import { visitsTo } from '@/platform/visits.ts';

/** Where the browser tells the visits. Nothing here is secret: the tool gives it to every visitor. */
export const Route = createFileRoute('/api/visits')({
  server: {
    handlers: {
      GET: () => {
        const to = visitsTo(process.env.VISITS_TO);
        return to
          ? Response.json(to, { headers: { 'cache-control': 'no-store' } })
          : new Response(null, { status: 204 });
      },
    },
  },
});
