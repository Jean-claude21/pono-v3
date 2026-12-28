import type { IconName } from './sprite.ts';

/** How a provider is shown: its real name and logo (never text alone). Keyed by provider or agent id. */
export const BRANDS: Record<string, { name: string; icon: IconName }> = {
  github: { name: 'GitHub', icon: 'l-github' },
  claude: { name: 'Claude Code', icon: 'l-claude' },
  codex: { name: 'Codex', icon: 'l-openai' },
  opencode: { name: 'OpenCode', icon: 'l-opencode' },
  netlify: { name: 'Netlify', icon: 'l-netlify' },
  coolify: { name: 'Coolify', icon: 'l-coolify' },
  neon: { name: 'Neon', icon: 'l-neon' },
  resend: { name: 'Resend', icon: 'l-resend' },
  glitchtip: { name: 'GlitchTip', icon: 'l-glitchtip' },
  sentry: { name: 'Sentry', icon: 'l-sentry' },
  umami: { name: 'Umami', icon: 'l-umami' },
  'umami-cloud': { name: 'Umami Cloud', icon: 'l-umami' },
  moneroo: { name: 'Moneroo', icon: 'l-moneroo' },
  stripe: { name: 'Stripe', icon: 'l-stripe' },
  posthog: { name: 'PostHog', icon: 'l-posthog' },
};

/** The brand of the host where the projects' code lives. */
export const CODE_BRAND = 'github';
