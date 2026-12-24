# @pono/tools

The person's own accounts at outside services (spec 038d, D-054).

- A **kind** of tool is an adapter (`ToolHost`): the categories it serves (spec 045), where its key
  is made, and `probe`, which tries a key and says whose account it is and where it can put things.
  Given by `main.ts`. An account is linked once, and offered in each of its categories.
- An **account** is a kind, a label, an address when self-hosted, and a key sealed by the vault. It is
  kept only after `probe` answered. No route, journal line or data copy gives the key back.
- A **project** uses one account per category (`project_tools`). `chooseTool` is one way for all: the
  place, what the tool `opens` there, its values given to the application, then the choice. `GIVES`
  says under which names and in which scopes. A failure closes what was opened.
- Two are held: the database (chosen at creation, or taken later: `takeDatabases`, spec 030) and the
  hosting (while a site lives on it).
- **The stack** (spec 046, D-076, `stack.ts`): one default tool per need, linked or not. A project just
  created takes them with `chooseTool`; what it could not take stays in `stack_misses` with its reason.
- **Any MCP server** (spec 048, D-072) is an account with no category (`any-server.ts`): `gestures.ts` ranks
  what it says it can do, `servers.ts` keeps the person's rules per project, `asks.ts` is the agent's two
  tools and its requests. A « yes » makes one call with the exact values shown, never a second one.
- **A new category**: a line in `TOOL_CATEGORIES`, its words, a line in `GIVES`, an adapter. No table.
- An account in use is not removed; its key can be replaced by one that reaches the same places.
- `databaseAccess` gives the key a project's databases were made with: null means Pono's own.
  Half-way through a move, each database is reached through the account it is on (`database_moves`).
- Checks run when the person asks, never on a timer.
