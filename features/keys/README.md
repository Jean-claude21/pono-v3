# keys

The person's agent connections: their own subscription, never an API key (D-014, after v2 D-106).

- Claude Code: the official long-lived token from `claude setup-token` (one year).
- Codex: its ChatGPT sign-in file (`~/.codex/auth.json`), never with an API key inside. It ends after
  some days: the date it gives is kept, and an ended sign-in is never offered for a work.

Each is sealed in the vault (AES-256-GCM, bound to the account and the agent), one per agent and
account. The API never returns it; the journal says who connected or disconnected, never the
value. `openConnection` gives it back to the work runner only (spec 007). The last quota an agent
reported during a work is kept per window, to show what remains.

Today the person pastes the token or file; the one-click sign-in run inside a sandbox comes with
spec 006.
