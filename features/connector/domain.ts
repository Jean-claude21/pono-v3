/** What a tool says about a spec (the fields it reads, from the specs feature). */
export interface SpecView {
  number: string;
  title: string;
  state: string;
  gate: string | null;
  prNumber: number | null;
  prUrl: string | null;
  failure: string | null;
}

/** What the assistant is told about Pono, once, when it connects. */
/**
 * What the assistant writes as a spec's request: its first line becomes the spec's title (013b, E8:
 * « Lancer la première spec avec Claude Code : créer… » became a title).
 */
const REQUEST_TEXT =
  "Only the change to build, in the person's words (its first line becomes the spec's title). Leave out instructions to Pono or to you, such as « launch the spec » or the agent's name.";

export const INSTRUCTIONS = [
  "Pono builds the person's application with their own coding agent, one spec at a time: one branch, one pull request to staging.",
  'Speak to the person in their language. Frame before launching: ask at most a few short questions, then use request_change with their words.',
  'Never answer « yes » for the person: call decide only with what they said. Show what the agent did: use wait_progress and show_preview, and describe the captures you receive.',
  'The spec number is shown but never required: the person may name a spec by its title.',
  "The project keeps its plan, decisions and lessons in its repository (project_files). A change to the plan is a change like any other: request_change, with the person's words.",
].join('\n');

export const STATE: Record<string, string> = {
  proposed: 'proposed, waiting for the person to validate it',
  validated: 'queued',
  in_progress: 'in progress',
  to_review: 'ready to review: the person says yes (to staging) or what to change',
  on_staging: 'on staging',
  abandoned: 'abandoned',
};

export const specLine = (spec: SpecView) =>
  [
    `Spec ${spec.number} « ${spec.title} »: ${STATE[spec.state] ?? spec.state}`,
    spec.prUrl ? `PR #${spec.prNumber}: ${spec.prUrl}` : null,
    spec.gate === 'stuck'
      ? 'the last work pushed nothing: the person says what to do, or abandons'
      : null,
    spec.failure ? `last step refused: ${spec.failure}` : null,
  ]
    .filter(Boolean)
    .join(' — ');

/** The tools, as listed to the assistant. */
export const TOOLS = [
  {
    name: 'list_projects',
    description: "The person's projects, with what waits for their decision.",
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'start_project',
    description:
      "Creates a project: a repository in the person's code host account, a production and a staging database. Takes about fifteen seconds.",
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: "The project's name, as the person says it." },
        idea: {
          type: 'string',
          description: "What the application is for, in the person's words.",
        },
      },
      required: ['name', 'idea'],
    },
  },
  {
    name: 'project_status',
    description:
      'Where a project is: its phase in its plan (« phase n of m »), its specs, what the agent is doing, what waits for the person, its latest decisions.',
    inputSchema: {
      type: 'object',
      properties: { project: { type: 'string', description: "The project's name or slug." } },
      required: ['project'],
    },
    _meta: { ui: { resourceUri: 'ui://pono/progress' } },
  },
  {
    name: 'project_files',
    description:
      "The project's own files: its brief, its plan (.pono/plan.yaml, phases and specs, with Pono's checks), its decisions, its lessons and the guide for agents. Read them before framing a change or answering « what did we decide? ». They change only through a spec (request_change).",
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string' },
        file: {
          type: 'string',
          enum: ['brief', 'plan', 'decisions', 'learnings', 'agents'],
          description: 'Only this file; all of them when left out.',
        },
      },
      required: ['project'],
    },
  },
  {
    name: 'request_change',
    description:
      'The person asks for a change: Pono makes it a spec and their agent builds it now (or after the spec in progress). Use their words.',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string' },
        request: {
          type: 'string',
          description: REQUEST_TEXT,
        },
        criteria: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional acceptance criteria agreed with the person.',
        },
      },
      required: ['project', 'request'],
    },
  },
  {
    name: 'propose_spec',
    description:
      "You suggest a spec; it waits for the person's « yes » (given through decide) before it starts.",
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string' },
        request: { type: 'string', description: REQUEST_TEXT },
        criteria: { type: 'array', items: { type: 'string' } },
      },
      required: ['project', 'request'],
    },
  },
  {
    name: 'list_specs',
    description: 'The specs of a project and their state.',
    inputSchema: {
      type: 'object',
      properties: { project: { type: 'string' } },
      required: ['project'],
    },
  },
  {
    name: 'decide',
    description:
      "The person's word on a spec: « yes » (validate a proposed spec, or move a spec to review onto staging), « change » with what to change, or « abandon ». Only with what the person said.",
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string' },
        spec: { type: 'string', description: 'The spec number (such as 003) or its title.' },
        answer: { type: 'string', enum: ['yes', 'change', 'abandon'] },
        comment: {
          type: 'string',
          description: "For « change »: what to change, in the person's words.",
        },
      },
      required: ['project', 'spec', 'answer'],
    },
  },
  {
    name: 'wait_progress',
    description:
      "Waits up to 50 seconds for the agent's next step, then tells what happened, with the latest capture of the application. Pass back the cursor you received.",
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string' },
        cursor: { type: 'number', description: 'The cursor of the previous answer (0 at first).' },
        seconds: { type: 'number', description: 'How long to wait, 50 at most.' },
      },
      required: ['project'],
    },
    _meta: { ui: { resourceUri: 'ui://pono/progress' } },
  },
  {
    name: 'show_preview',
    description:
      'A link to the application as it runs in the sandbox (one hour), and its latest capture.',
    inputSchema: {
      type: 'object',
      properties: { project: { type: 'string' } },
      required: ['project'],
    },
    _meta: { ui: { resourceUri: 'ui://pono/preview' } },
  },
] as const;
