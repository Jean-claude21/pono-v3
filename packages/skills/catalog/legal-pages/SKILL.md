---
name: legal-pages
description: "Write the legal pages of a public site (legal notice, terms, privacy, cookies) from the person's real facts. Use for any public site before it goes live."
---

# Legal pages

They are written from real facts. They are a starting point, not legal advice: say so in your report,
and suggest a professional review when the data is sensitive (health, children, payments).

Pono's application starter already has these pages: they appear once the facts are in `src/site.ts`.
Fill the facts; do not write the pages again.

## The pages

1. **Legal notice**: who publishes the site (name, legal form, registration number when there is one,
   address, e-mail), who answers for its content, who hosts it.
2. **Terms**: what the service does, what it does not promise, how an account ends. Terms of sale when
   the site sells.
3. **Privacy**: which data, why, how long, who receives it, how to ask to see or delete it.
4. **Cookies**: the real list. Only strictly needed ones: one line is enough. Others need consent first.

## How

- A missing fact is never invented: leave the page unpublished and list the questions in your report.
- Links at the bottom of every public page, and on sign-in and sign-up.
- Every form says what its data is for, with a link to the privacy page.
- When a spec adds accounts, payments, a newsletter or a service that receives data, the privacy page
  changes in the same spec, with its date.
