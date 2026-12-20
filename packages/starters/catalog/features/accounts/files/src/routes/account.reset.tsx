import { createFileRoute } from '@tanstack/react-router';
import { ResetForm } from '@/features/accounts/AccountForms.tsx';

export const Route = createFileRoute('/account/reset')({
  validateSearch: (search: Record<string, unknown>) => ({ token: String(search.token ?? '') }),
  component: function Reset() {
    const { token } = Route.useSearch();
    return <ResetForm token={token} />;
  },
});
