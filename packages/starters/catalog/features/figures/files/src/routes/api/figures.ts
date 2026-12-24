import { createFileRoute } from '@tanstack/react-router';
import { figures } from '@/figures.ts';
import { answerFigures } from '@/platform/figures.ts';

/** The application's own totals, for Pono only. */
export const Route = createFileRoute('/api/figures')({
  server: { handlers: { GET: ({ request }) => answerFigures(request, figures) } },
});
