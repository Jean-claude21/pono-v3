import { createServerFn } from '@tanstack/react-start';
import { visitsTo } from '@/platform/visits.ts';
import type { Audience } from './domain.ts';

const NAMES = { umami: 'Umami', posthog: 'PostHog' };

/** Who receives the visits of this version of the site; null on a preview, a test, or without a tool. */
export const getAudience = createServerFn({ method: 'GET' }).handler(
  async (): Promise<Audience | null> => {
    const to = visitsTo(process.env.VISITS_TO);
    return to && { name: NAMES[to.kind], host: new URL(to.url).host };
  },
);
