# payments — take payments with Moneroo

Mobile money and cards through Moneroo's hosted checkout. The site never sees a card or a PIN.

- `createOrder(db(), { label, amount, currency, email, name })` on the server: the amount is an
  integer in the currency's unit, taken from the server's own prices, never from the browser;
- `<PayButton order={id} />` opens Moneroo's checkout for that order;
- `/payments/return` says « Payment confirmed » **only** once Moneroo verified it; otherwise « we are
  confirming » (the return address proves nothing);
- `/api/payments/webhook`: the signature (`X-Moneroo-Signature`, HMAC-SHA256 of the raw body) is
  checked, then the payment is verified again with Moneroo: status success, our order in its
  metadata, same currency, at least the amount due. A payment is recorded once (`payments.provider_id`
  unique), then the order is paid. The return page goes through the same confirmation.

## Needs

The ready feature **database** (copy it first).

## Copy

`files/` into the project: `migrations/0002_payments.sql` (rename it to the next free number if
taken), `src/platform/payments.ts`, `src/features/payments/`, `src/routes/payments.return.tsx`,
`src/routes/api.payments.webhook.ts`, `tests/payments.test.ts`. Then write the part of the app that
sells: it creates the order on the server and shows `PayButton`.

## Its figures

`src/features/payments/figures.ts` needs the ready feature **figures** (there already in Pono's
application). Add to the list of `src/figures.ts` `paidOrders`, and `takenIn('XOF')` for each currency
the application sells in: Pono then shows them.

## Secrets (ask with `request_secret`, never in the chat; service `api.moneroo.io`)

| Name                     | What                                                        |
| ------------------------ | ----------------------------------------------------------- |
| `MONEROO_SECRET_KEY`     | the secret key of the person's Moneroo app (test key first) |
| `MONEROO_WEBHOOK_SECRET` | the signing secret of the webhook set in Moneroo            |

In Moneroo, the webhook address is `<site address>/api/payments/webhook`, event `payment.success`.

## Legal

Add to `processors` in `src/site.ts`: `{ name: 'Moneroo', country, purpose: { fr: 'paiements en
ligne', en: 'online payments' } }`, with the country Moneroo's own legal notice gives (read it, never
guess), and to `dataUses`:

```ts
{
  what: { fr: 'Nom, e-mail, montant et état des commandes', en: 'Name, e-mail, amount and state of orders' },
  why: { fr: 'encaisser et prouver vos paiements', en: 'taking and proving your payments' },
  kept: { fr: 'le temps exigé par la loi comptable', en: 'as long as accounting law requires' },
}
```

then move `legalUpdated` to today.
