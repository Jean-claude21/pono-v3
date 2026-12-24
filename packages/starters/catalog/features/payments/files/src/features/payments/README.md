# payments

Orders paid through Moneroo's hosted checkout. An order is paid only when Moneroo verified the
payment (right order, currency, amount), recorded once.

- `domain.ts`: the decision (pure).
- `store.ts`: the tables `orders` and `payments`; `confirmPayment` for the webhook and the return page.
- `figures.ts`: the orders paid and the money taken in a period, listed in `src/figures.ts`.
- `server.ts`: `payOrder` (opens the checkout) and `orderState` (the return page).
- `PaymentReturn.tsx`, `texts.ts`: the return page and the Pay button, in French and English.
