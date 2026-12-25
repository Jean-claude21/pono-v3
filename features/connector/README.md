# @pono/connector

Pono in the person's assistant (ChatGPT, claude.ai, Claude Code, Codex): an MCP server at `/mcp`
with a handful of tools that drive the same use cases as the console, and the OAuth that lets the
assistant act for the person.

- `oauth.ts`: dynamic client registration, authorization code with PKCE (S256), one-hour access
  tokens and rotating refresh tokens, all kept hashed; the consent and the disconnection.
- `tools.ts`: the tools and the instructions given to the assistant; text answers with images.
- `screens.ts`, `cards-screens.ts`: the cards shown in the chat; `cards.ts`: their data and words.
- `server.ts`: the OAuth metadata and endpoints, the MCP endpoint, the console's consent and list.

Decision: D-021.
