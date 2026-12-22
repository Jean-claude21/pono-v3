---
name: no-secrets
description: 'Keep keys out of the code. Use before writing any configuration, client or integration.'
---

# No secrets in the code

- Read every key from an environment variable, and document it in `.env.example` with an empty value.
  Never commit a `.env` file.
- When the application needs a key, ask for it with the `request_secret` tool: its name in capitals,
  what it is for, and the service it calls. The person gives the value in Pono's console.
- Never write a key in a commit, a log, an error, a test or your report. If you meet one in the
  code, take it out, say where it was, and tell the person to replace it at its service.
- In the sandbox you only have development keys. Production keys never come here.
- Pono checks every delivery: a value it knows, or a text shaped like a key, stops the push.
