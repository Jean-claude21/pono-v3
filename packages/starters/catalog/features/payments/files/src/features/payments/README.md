# payments

Orders paid through the hosted checkout of the provider chosen in Pono (`src/platform/payments.ts`, the
only file that knows which). An order is paid only when the provider confirmed a payment opened here
(right currency, amount), recorded once. Amounts are in the currency's smallest unit.

- `domain.ts`: the decision (pure).
- `store.ts`: the tables `orders`, `checkouts` and `payments`; `confirmPayment` for the webhook, `confirmOrder` for
  the return page.
- `figures.ts`: the orders paid and the money taken in a period, listed in `src/figures.ts`.
- `server.ts`: `payOrder` (opens the checkout) and `orderState` (the return page).
- `PaymentReturn.tsx`, `texts.ts`: the return page and the Pay button, in French and English.
