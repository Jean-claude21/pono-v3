import { createFileRoute } from '@tanstack/react-router';
import { confirmPayment } from '@/features/payments/store.ts';
import { db } from '@/platform/db.ts';
import { signed } from '@/platform/payments.ts';

/**
 * Moneroo's webhook. A wrong signature gets 400; a payment.success is verified again with Moneroo
 * and recorded once. 502 when Moneroo cannot be asked: it sends the event again later.
 */
export const Route = createFileRoute('/api/payments/webhook')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const raw = await request.text();
        if (
          !signed(
            raw,
            request.headers.get('x-moneroo-signature'),
            process.env.MONEROO_WEBHOOK_SECRET,
          )
        )
          return new Response('bad signature', { status: 400 });
        const event = JSON.parse(raw) as { event?: string; data?: { id?: string } };
        if (event.event !== 'payment.success' || !event.data?.id)
          return new Response(null, { status: 204 });
        const state = await confirmPayment(db(), event.data.id);
        return new Response(null, { status: state ? 204 : 502 });
      },
    },
  },
});
