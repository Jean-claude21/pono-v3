# figures — tell the application's own figures

Sign-ups, orders, bookings: what the person wants to follow, as totals. Pono asks for them when somebody
looks, once an hour at most, and shows them beside the period before. A project started from Pono's
application already has these files, with an empty list; an older one copies them.

- `src/figures.ts`: the list. One entry is one figure in Pono; nothing else to change.
- `src/platform/figures.ts`: what a figure is, and the answer.
- `src/routes/api/figures.ts`: the address Pono asks.

## Copy

`files/` into the project, unless `src/platform/figures.ts` is there. Never overwrite a `src/figures.ts`
that has entries.

## Add a figure

```ts
{
  key: 'bookings',
  name: { fr: 'Réservations', en: 'Bookings' },
  unit: 'count',
  better: 'up',
  read: async ({ from, to }) => {
    const rows = await db().query<{ n: number }>(
      'select count(*)::int as n from bookings where created_at >= $1 and created_at < $2',
      [from, to],
    );
    return rows[0]!.n;
  },
}
```

Write the query in the feature it is about (`src/features/<name>/figures.ts`) and list it in
`src/figures.ts`. `accounts` and `payments` bring theirs. Test it on a real database: something inside
the period, before it, and on its last instant (not included).

A figure needs a date for each thing it counts. When the table has none, add the column in a migration:
what came before stays unknown, and the person is told.

## Another stack

Keep the file name `src/platform/figures.ts`: Pono looks for it. `GET /api/figures?from=&middle=&to=`
answers `{ figures: [{ key, name, unit, currency?, better, now, before }] }`, `now` from `middle` to
`to`, `before` from `from` to `middle`; at most 20.

## Given at the release

Pono gives `PONO_FIGURES_TOKEN` to the live site only. Without it the address answers 404, and 401 to
anyone else, before any query.

## Never

- Never tell a name, an e-mail, a row or a list: totals only, in the values and in the names.
- Never write a zero for what is not known: `null`.
- Never answer without the pass, nor write it in a log.
