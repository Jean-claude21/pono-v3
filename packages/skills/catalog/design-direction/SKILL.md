---
name: design-direction
description: 'Write the design direction of the project in DESIGN.md before building pages, then build from it. Use for the first visible spec of a project, or when the person wants another look.'
---

# Design direction

A clean design comes from a written direction, not from a theme picked in a list.

## Before writing: read the subject

Read the project's brief (`brief.md`). Answer in one line each, in the person's terms:

- **Subject**: what is sold or shown, its materials and its vocabulary.
- **Audience**: who looks at it, on what device, in what moment.
- **Job of the first screen**: the one thing a visitor must understand and do.
- **Kind of surface**: a page that persuades, a tool that operates, a page that is read. A tool gets
  restraint and density; a shop front gets one bold idea.

What the brief does not say, write as an open question in your report. Do not guess a brand.

## Write `DESIGN.md` at the root of the repository

1. **Overview**: a visual thesis in two or three sentences: the mood, the material, the energy.
   « A cobbler's workshop: tan leather, warm light, the shoe shown large », not « modern and clean ».
2. **Colours**: each named from the subject, with its one role and its value. One action colour.
3. **Typography**: one display face with character, one quiet text face. Two families at most.
4. **Layout, shapes, motion**: a short paragraph each, with the reason.
5. **Voice**: tone, button verbs, empty and error states.
6. **What this project refuses.**

Then write the values once, as CSS variables, and use the variables everywhere.

## The rules every direction keeps

- No cards by default: a card is for an object the person handles.
- The first screen: the brand, one headline, one sentence, one main action, one real image.
- One idea per section. No numbered markers on what is not a sequence.
- Text at least 4.5:1 on its background, focus visible, readable at 390 px wide.
- Motion answers an action, or one entrance; honour `prefers-reduced-motion`.
- Real content: the brief's names, products and prices, never invented ones.

## Check

Look at the result with Pono's `look` tool, desktop and phone, and answer honestly:

- Without the logo, could this first screen belong to another site?
- Does the main image show the real subject?
- Is it clear in five seconds what this is and what to do?

If one answer is wrong, change the direction or the page, not the test.
