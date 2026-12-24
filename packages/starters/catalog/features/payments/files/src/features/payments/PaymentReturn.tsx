import { useState } from 'react';
import { useT } from '@/platform/i18n.ts';
import { payOrder, type OrderState } from './server.ts';
import { paymentTexts } from './texts.ts';

/** Back from the provider: « confirmed » only once the payment is verified; never on the address alone. */
export function PaymentReturn({
  state,
  label = '',
}: Readonly<{ state: OrderState; label?: string }>) {
  const t = useT(paymentTexts);
  return (
    <section className="prose narrow" aria-live="polite">
      <h1>{t(`title_${state}`)}</h1>
      <p className={state === 'paid' ? 'ok' : undefined}>{t(state, { label })}</p>
      <p>
        {state === 'pending' ? (
          <a href={typeof window === 'undefined' ? '' : window.location.href}>{t('reload')}</a>
        ) : (
          <a href="/">{t('home')}</a>
        )}
      </p>
    </section>
  );
}

/** A « Pay » button for an order the server created; sends the buyer to the provider's checkout. */
export function PayButton({ order }: Readonly<{ order: string }>) {
  const t = useT(paymentTexts);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  async function pay() {
    setBusy(true);
    const answer = await payOrder({ data: { order } }).catch(
      () => ({ ok: false, reason: 'refused' }) as const,
    );
    if (answer.ok) {
      window.location.assign(answer.url);
      return;
    }
    setBusy(false);
    setProblem(answer.reason);
  }
  return (
    <div className="form">
      <button type="button" onClick={pay} disabled={busy}>
        {busy ? t('paying') : t('pay')}
      </button>
      {problem ? (
        <p role="status" className="bad">
          {t(`pay_${problem}` as 'pay_refused')}
        </p>
      ) : null}
    </div>
  );
}
