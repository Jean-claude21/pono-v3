import { createFileRoute } from '@tanstack/react-router';
import { PaymentReturn } from '@/features/payments/PaymentReturn.tsx';
import { orderState } from '@/features/payments/server.ts';

export const Route = createFileRoute('/payments/return')({
  validateSearch: (search: Record<string, unknown>) => ({
    order: String(search.order ?? ''),
    paymentId: search.paymentId ? String(search.paymentId) : undefined,
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => orderState({ data: deps }),
  component: function Return() {
    return <PaymentReturn {...Route.useLoaderData()} />;
  },
});
