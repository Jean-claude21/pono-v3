# work

Where the person's agent works (spec 006, D-016). 007 adds driving the agent over ACP.

- One sandbox per project, created at the first work, at Pono's own sandbox host. Open (create or
  wake), pause, stop (deleted at the host, recreated at the next work). It pauses by itself after
  15 minutes without activity.
- The environment is built by hand: work folders, pinned agent adapters, and only the variables
  listed by `agentEnvironment`. The server's environment never reaches the sandbox.
- Network allow list: Pono's relay and the package registries. No code host (bundles, proof P4),
  no model provider (relay, proof E3).
- **The person's token never enters the sandbox.** The agent holds a pass (kept hashed); the
  relay `/relay/model/*` swaps it for the real token and forwards model calls only. A revoked
  pass, a stopped sandbox or a disconnected agent is refused at once (`agent_disconnected`).
- Preview: a signed one-hour link to port 3000, refused while nothing listens.
- Hosts are ports (`SandboxHost`, `AgentRuntime`); providers live in `packages/adapters/`.

Rules: every query is scoped (RLS forced); no pass, token, header or body in logs or journal.

- **The included agent** (spec 064, `included.ts`): one trial per person, over all projects. The host's
  budget of a sandbox is zero, opened for a work and closed after it; one sandbox holds it at a time.
