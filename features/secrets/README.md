# @pono/secrets

The secrets of a project's application (spec 021, D-034).

- A name (`RESEND_API_KEY`), a scope (`development` for the sandbox and the preview, `production`
  kept for the releases) and a value sealed with the vault. The value is never read back by a route,
  a tool or the journal: it is replaced or removed.
- Names of Pono, of the sandbox and of the agents are refused.
- Requests: the agent (`request_secret` on the relay, served by `@pono/work`) or the assistant asks
  for a name with a reason; giving the secret closes the request. The value is pasted in the
  console, never in the chat.
- `@pono/work` reads the development values and their services: it writes them into
  `~/pono/app.env` (single-quoted, each length checked in the sandbox), opens the services in the
  network list, and adds every value of the project, both scopes, to the check before a push.
- The assistant has one tool, `project_secrets` (`@pono/connector`): list, or ask with a name.
