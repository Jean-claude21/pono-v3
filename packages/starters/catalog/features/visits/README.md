# visits — count the visits in the application itself, for its own figures

A total per hour, kept in the application's own database. One arrival is one visit: somebody who goes from
page to page counts once, a reload does not count. It is the base of every « per 100 visits » figure, and
what tells Pono whether there were enough visits to conclude.

Nothing about a person is kept, sent or read: no cookie, no address, no page, no identifier. Known robots,
driven browsers, and people who ask not to be followed (Do Not Track, Global Privacy Control) do not count.

## Needs

- The ready feature **database** (copy it first) and **figures**.

## Copy

`files/` into the project, with the next free number for `migrations/0001_visits.sql`. Then:

1. In `src/router.tsx`, after `countVisits(router)`: `countArrival();`, imported from
   `@/features/visits/browser.ts`.
2. In `src/figures.ts`: add `visits`, imported from `@/features/visits/figures.ts`.

## A figure per 100 visits

```ts
import { perVisit } from '@/features/visits/figures.ts';

export const signupRate = perVisit({
  key: 'signup_rate',
  name: { fr: 'Inscriptions pour 100 visites', en: 'Sign-ups per 100 visits' },
  better: 'up',
  count: (period) => countSignUps(db(), period),
});
```

Without a visit there is no rate (`null`), never a zero. The value stays a share, from 0 to 1: Pono shows it
as a percentage (0.03 reads « 3 % »). Never multiply it by 100.

## Never

- Never add a cookie, an identifier, an address or a page to this count.
- It counts visits, not people: say « visits » in every text.
