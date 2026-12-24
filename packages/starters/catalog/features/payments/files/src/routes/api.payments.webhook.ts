import { createFileRoute } from '@tanstack/react-router';
import { confirmPayment } from '@/features/payments/store.ts';
import { db } from '@/platform/db.ts';
import { paymentIn } from '@/platform/payments.ts';

/**
 * The provider's webhook, used as a doorbell: only the payment's id is read, and the provider itself is
 * asked. An invented or repeated call therefore pays nothing. 200 once heard (some providers count any
 * other answer as a failure); 502 when the provider cannot be asked: it calls again later.
 */
export const Route = createFileRoute('/api/payments/webhook')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const id = paymentIn(await request.text());
        if (!id) return new Response('no payment named', { status: 400 });
        const state = await confirmPayment(db(), id);
        return new Response(null, { status: state === null ? 502 : 200 });
      },
    },
  },
});
