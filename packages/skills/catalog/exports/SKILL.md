---
name: exports
description: 'Export data as CSV or PDF. Use when people need to take their data out.'
---

# Exports

- CSV in UTF-8 with its byte order mark, so that spreadsheets read accents, a header row in the
  person's language, dates in ISO 8601.
- A cell that starts with `=`, `+`, `-` or `@` is prefixed with an apostrophe: a spreadsheet would run it.
- An export holds only what the person may read: the same access rule as the screen, checked on the
  server.
- It follows the filters on the screen, and its file name says what and when.
- A long export runs in the background and is given by a link that expires.
- A PDF is readable in black and white, with page numbers and the date.
- When nothing matches, say so instead of giving an empty file.
