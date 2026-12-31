import { createFileRoute, redirect } from '@tanstack/react-router';
import { asView } from '@/roadmap/labels.ts';
import { placeOf } from '@/shell/places.ts';

/** The roadmap is a tab of the project (spec 038b): its old address, written in chats, leads there. */
export const Route = createFileRoute('/projects/$slug_/roadmap')({
  validateSearch: (search: Record<string, unknown>): { view?: string } =>
    search.view === undefined ? {} : { view: asView(search.view) },
  beforeLoad: ({ params, search }) => {
    throw redirect({
      to: '/projects/$slug',
      params: { slug: params.slug },
      search: placeOf({ tab: 'plan', ...(search.view ? { view: search.view } : {}) }),
    });
  },
});
