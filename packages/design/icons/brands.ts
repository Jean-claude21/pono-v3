import type { IconName } from './sprite.ts';

/** How a provider is shown: its real name and logo (never text alone). Keyed by provider or agent id. */
export const BRANDS: Record<string, { name: string; icon: IconName }> = {
  github: { name: 'GitHub', icon: 'l-github' },
  claude: { name: 'Claude Code', icon: 'l-claude' },
  codex: { name: 'Codex', icon: 'l-openai' },
};
