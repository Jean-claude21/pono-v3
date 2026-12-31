# feedback — « Give feedback », on every page

A small button opens a form: a problem, an idea or something liked, and a few words. No name, no e-mail, no
account. What people write is kept in the application's database for twelve months, shown to nobody in the
application, and told to Pono, where the person who owns the application sorts it.

## Needs

- The ready features **database** (copy it first) and **figures**.
- Nothing to ask: Pono gives `PONO_FEEDBACK_URL` to the live site. Without it, the words are only kept.

## Copy

`files/` into the project, with the next free number for `migrations/0001_feedback.sql`. Then:

1. In `src/routes/__root.tsx`, in the footer: `<Feedback />`, imported from `@/features/feedback/Feedback.tsx`.
2. In `src/figures.ts`: add `problems`, imported from `@/features/feedback/figures.ts`.

## Legal

Add to `dataUses` in `src/site.ts`, and move `legalUpdated` to today:

```ts
{
  what: { fr: 'Avis laissés avec « Donner mon avis » et la page concernée', en: 'Feedback left with “Give feedback” and the page it is about' },
  why: { fr: 'corriger et améliorer l’application', en: 'repairing and improving the application' },
  kept: { fr: 'douze mois', en: 'twelve months' },
}
```

## Never

- Never show what people wrote on a public page, nor turn it into a testimonial.
- Never ask for a name or an address in this form: `contact` is there for an answer.
