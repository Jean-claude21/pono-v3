import { z } from 'zod';

/** What the person pastes to link an agent, described so that nothing else has to know the agent. */
export type AgentSecret =
  | {
      kind: 'token';
      /** The whole pasted text. */
      pattern: RegExp;
      /** An API key of the same provider: never accepted, the work runs on the subscription. */
      refused: RegExp;
      problem: string;
    }
  | {
      kind: 'file';
      /** The field of the JSON file that holds an API key; it must be empty. */
      refusedField: string;
      /** The fields that must hold a text, by path. */
      required: readonly string[];
      /** The signed token, by path, that says when the sign-in ends; absent: unknown. */
      dated?: string;
      problem: string;
    };

export interface AgentCard {
  id: string;
  /** Its own name, the same in every language. */
  name: string;
  /** Null: nothing to link, the agent is included with Pono for a limited trial (spec 064). */
  link: { command: string; secret: AgentSecret } | null;
}

/**
 * Every agent a work may run with (spec 069). Adding one is a card here, an adapter in
 * `packages/adapters/` and its words in the console; no engine code names an agent.
 */
export const AGENT_CARDS = [
  {
    id: 'claude',
    name: 'Claude Code',
    link: {
      command: 'claude setup-token',
      secret: {
        kind: 'token',
        pattern: /^sk-ant-oat\d{2}-[A-Za-z0-9_-]{20,}$/,
        refused: /^sk-ant-api/,
        problem: 'not_a_subscription_token',
      },
    },
  },
  {
    id: 'codex',
    name: 'Codex',
    link: {
      command: 'codex login',
      secret: {
        kind: 'file',
        refusedField: 'OPENAI_API_KEY',
        required: ['tokens.refresh_token', 'tokens.access_token'],
        dated: 'tokens.access_token',
        problem: 'not_a_codex_file',
      },
    },
  },
  { id: 'opencode', name: 'OpenCode', link: null },
] as const satisfies readonly AgentCard[];

type Card = (typeof AGENT_CARDS)[number];
type Linked = Extract<Card, { link: object }>;

export const CodingAgent = z.enum(AGENT_CARDS.map((a) => a.id) as [Card['id'], ...Card['id'][]]);
export type CodingAgent = z.infer<typeof CodingAgent>;

/** The agents a person links with their own subscription. */
export const LINKED_CARDS = AGENT_CARDS.filter((a): a is Linked => a.link !== null);
export const LinkedAgent = z.enum(
  LINKED_CARDS.map((a) => a.id) as [Linked['id'], ...Linked['id'][]],
);
export type LinkedAgent = z.infer<typeof LinkedAgent>;

export const cardOf = (id: CodingAgent): AgentCard => AGENT_CARDS.find((a) => a.id === id)!;

/** Included with Pono: it needs no account, and never takes over from the person's own agent. */
export const isIncluded = (id: CodingAgent): boolean => cardOf(id).link === null;
export const INCLUDED_AGENT = AGENT_CARDS.find((a) => a.link === null)!.id;

/** The agent named when nobody has chosen one yet. */
export const FIRST_AGENT: CodingAgent = LINKED_CARDS[0]!.id;
