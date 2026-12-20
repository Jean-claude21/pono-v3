# legal

The legal notice, the privacy policy and the terms of use, built only from the facts in
`src/site.ts`. A page exists, and its link shows in the footer, only when its facts are given:

| Page    | Needs                                                     |
| ------- | --------------------------------------------------------- |
| notice  | publisher name, address and e-mail; host name and address |
| privacy | publisher name and e-mail; `legalUpdated`                 |
| terms   | publisher name and e-mail; `legalUpdated`                 |

When a feature collects data, sets a cookie or uses a processor, add it to `dataUses`, `cookies`
or `processors` in `src/site.ts`, and move `legalUpdated` to today.
