import type { LinkedAgent } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';

/** What the console says about linking each agent; what is pasted is in the agent's card (069). */
export const AGENT_WORDS: Record<
  LinkedAgent,
  {
    step1: () => string;
    step2: () => string;
    /** When the command is not found: install the agent first (official guide). */
    missing: () => string;
    installUrl: () => string;
  }
> = {
  claude: {
    step1: m.agents_claude_step1,
    step2: m.agents_claude_step2,
    missing: m.agents_claude_missing,
    installUrl: m.agents_claude_install_url,
  },
  codex: {
    step1: m.agents_codex_step1,
    step2: m.agents_codex_step2,
    missing: m.agents_codex_missing,
    installUrl: m.agents_codex_install_url,
  },
};
