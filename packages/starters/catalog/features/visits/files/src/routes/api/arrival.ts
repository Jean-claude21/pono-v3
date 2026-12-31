import { createFileRoute } from '@tanstack/react-router';
import { isRobot } from '@/features/visits/domain.ts';
import { addVisit } from '@/features/visits/store.ts';
import { db } from '@/platform/db.ts';

/** One more visit. Only a page of this site may say it; its body, if any, is not read. */
export const Route = createFileRoute('/api/arrival')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const ours = request.headers.get('sec-fetch-site') === 'same-origin';
        if (ours && process.env.DATABASE_URL && !isRobot(request.headers.get('user-agent')))
          await addVisit(db());
        return new Response(null, { status: 204 });
      },
    },
  },
});
