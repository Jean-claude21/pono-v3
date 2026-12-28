/** Where the included model answers: the sandbox host's own router, wired in main.ts. */
export interface IncludedModel {
  baseUrl: string;
  /** The variable of the sandbox that holds the model's key: named here, read only over there. */
  keyVariable: string;
}

/** The key's file, in the sandbox user's home. */
const KEY_FILE = '.pono/included-model';

/**
 * OpenCode in a Pono sandbox (implements work's AgentRuntime, spec 064), with the model included
 * by the sandbox's host. It talks ACP by itself. Checked with 1.19.5 on 2026-12-28: without rules
 * it asks nothing before a command, so `bash: ask` lets Pono's rule decide; it reads the skills
 * of `~/.claude/skills`; a spent budget comes back as an internal error whose text says it.
 */
export function openCodeRuntime(model: IncludedModel) {
  const config = {
    autoupdate: false,
    share: 'disabled',
    // Only the included model: nothing else could be reached anyway.
    enabled_providers: ['included'],
    model: 'included/default',
    small_model: 'included/default',
    provider: {
      included: {
        npm: '@ai-sdk/openai-compatible',
        name: 'Included',
        options: { baseURL: model.baseUrl, apiKey: `{file:~/${KEY_FILE}}` },
        models: {
          default: {
            name: 'Included',
            tool_call: true,
            attachment: true,
            modalities: { input: ['text', 'image'], output: ['text'] },
            limit: { context: 200_000, output: 32_000 },
          },
        },
      },
    },
    permission: {
      edit: 'allow',
      bash: 'ask',
      webfetch: 'deny',
      websearch: 'deny',
      // The skills and the ready features live outside the project's folder.
      external_directory: 'allow',
    },
  };
  return {
    agent: 'opencode' as const,
    packages: ['opencode-ai@1.19.5'],
    adapter: 'opencode',
    adapterArgs: ['acp'],
    /** The relay carries nothing for it: no connection of the person exists. */
    modelPaths: [] as string[],
    mode: null,
    skillsDir: '.claude/skills',
    included: {
      network: [new URL(model.baseUrl).hostname],
      /** Puts the key where the agent reads it, without it ever leaving the sandbox. */
      prepare: `umask 077 && mkdir -p ~/.pono && [ -n "$${model.keyVariable}" ] && printf %s "$${model.keyVariable}" > ~/${KEY_FILE} && echo included-ready`,
      isSpent(error: unknown): boolean {
        const said = error as { message?: unknown } | null;
        return typeof said?.message === 'string' && /budget exhausted/i.test(said.message);
      },
      /** Above the project's own file, which could otherwise loosen the rules. */
      environment(): Record<string, string> {
        return { OPENCODE_CONFIG_CONTENT: JSON.stringify(config) };
      },
    },
    environment(): Record<string, string> {
      return {};
    },
    files(): { path: string; content: string }[] {
      return [];
    },
    forward(): Promise<Response> {
      return Promise.resolve(new Response(null, { status: 403 }));
    },
    readQuota() {
      return [];
    },
    refusal() {
      return null;
    },
  };
}
