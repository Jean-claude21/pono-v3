# payments — take payments through the account chosen in Pono

Moneroo or Stripe today: mobile money and cards through the provider's hosted checkout. The site never sees a card or a PIN, and
its code never says which provider: the person chooses it in Pono, and may change it.

- `createOrder(db(), { label, amount, currency, email, name })` on the server. The amount is an integer
  in the currency's **smallest unit**: 1250 for 12.50 EUR, 5000 for 5000 XOF. It comes from the server's
  own prices, never from the browser;
- `<PayButton order={id} />` opens the checkout for that order;
- `/payments/return` says « Payment confirmed » **only** once the provider confirmed it; otherwise « we
  are confirming » (the return address proves nothing);
- `/api/payments/webhook` is a doorbell: only the payment's id is read, for a payment opened here, and the
  provider is asked. Paid, same currency, at least the amount due: recorded once, the order is paid. An
  invented call pays nothing, so there is no signing secret to keep.

## Needs

The ready feature **database** (copy it first). A payment account linked and chosen in Pono: the tool
`choose_tool`, category `payment`, or the console. Until then the button says payment is not set up yet.

## Copy

`files/` into the project: `migrations/0002_payments.sql` (rename it to the next free number if
taken), `src/platform/payments.ts`, `src/features/payments/`, `src/routes/payments.return.tsx`,
`src/routes/api.payments.webhook.ts`, `tests/payments.test.ts`. Then write the part of the app that
sells: it creates the order on the server and shows `PayButton`.

## Its figures

`src/features/payments/figures.ts` needs the ready feature **figures** (there already in Pono's
application). Add to the list of `src/figures.ts` `paidOrders`, and `takenIn('XOF')` for each currency
the application sells in: Pono then shows them.

## Secrets (given by Pono with the choice: do not ask for them, never write them)

| Name                 | What                                                          |
| -------------------- | ------------------------------------------------------------- |
| `PAYMENT_WITH`       | the provider                                                  |
| `PAYMENT_SECRET_KEY` | its key: a test key for the test version, the real one online |

## Legal

Add the provider chosen to `processors` in `src/site.ts`: `{ name, country, purpose: { fr: 'paiements en
ligne', en: 'online payments' } }`, with the country its own legal notice gives (read it, never guess),
and to `dataUses`:

```ts
{
  what: { fr: 'Nom, e-mail, montant et état des commandes', en: 'Name, e-mail, amount and state of orders' },
  why: { fr: 'encaisser et prouver vos paiements', en: 'taking and proving your payments' },
  kept: { fr: 'le temps exigé par la loi comptable', en: 'as long as accounting law requires' },
}
```

then move `legalUpdated` to today.
