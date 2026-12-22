import { createFileRoute, redirect } from '@tanstack/react-router';

/** The agents are a tab of the connections (spec 038b): the old address leads there. */
export const Route = createFileRoute('/agents')({
  beforeLoad: () => {
    throw redirect({ to: '/connections', search: { tab: 'agents' } });
  },
});
