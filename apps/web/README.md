# @pono/web

Pono's console (TanStack Start). Routes are thin: they render a feature's screens from
`features/<name>/ui/`. Every visible text comes from `packages/i18n/messages/{fr,en}.json`.

## Pages (spec 038b)

Every signed-in page is `shell/Shell.tsx`: title, state, actions, then its tabs (`shell/Tabs.tsx`). The
tab and its view live in the address (`usePageSearch`). A hidden tab stays mounted, so a text begun in
it is kept. A new screen is a tab of an existing page before it is a new page.
