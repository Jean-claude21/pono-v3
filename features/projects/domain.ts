import { z } from 'zod';

/** The steps of a creation, in order. A finished step is kept and never redone. */
export const STEPS = [
  'repository',
  'seed',
  'ci',
  'staging_branch',
  'protection',
  'database_production',
  'database_staging',
] as const;
export type Step = (typeof STEPS)[number];

export const PROJECT_STATES = ['creating', 'ready', 'failed'] as const;
export type ProjectState = (typeof PROJECT_STATES)[number];

/** What the person gives to create a project. */
export const NewProject = z.object({
  name: z.string().trim().min(2).max(60),
  idea: z.string().trim().max(500).default(''),
});
export type NewProject = z.infer<typeof NewProject>;

/**
 * The project's short address, also its repository name: lowercase letters, digits and single
 * dashes, at most 40 characters. Accents are dropped (« Café » → « cafe »). Null when nothing is left.
 */
export function slugFor(name: string): string | null {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');
  return slug.length > 0 ? slug : null;
}

/** The first step not yet finished, or null when the project is complete. */
export function nextStep(done: ReadonlySet<string>): Step | null {
  return STEPS.find((step) => !done.has(step)) ?? null;
}

/** The name of a database project at the host: unique, and readable in the host's console. */
export function databaseName(
  slug: string,
  projectId: string,
  kind: 'production' | 'staging',
): string {
  const base = `pono-${slug}-${projectId.slice(0, 6)}`;
  return kind === 'production' ? base : `${base}-staging`;
}

/** The vault context of a database address: bound to its project and use. */
export function databaseContext(projectId: string, step: Step): string {
  return `project:${projectId}:${step}`;
}

/** The files of the first commit: what the agent and the chat read first. */
export function startingFiles(project: {
  name: string;
  idea: string;
}): { path: string; content: string }[] {
  const idea = project.idea || '—';
  return [
    { path: 'README.md', content: `# ${project.name}\n\n${idea}\n` },
    {
      path: 'brief.md',
      content: `# Brief\n\n## Idea\n\n${idea}\n\n## Scoping\n\nWritten with the person when the project is scoped.\n`,
    },
    {
      path: '.pono/plan.yaml',
      content: `# The project's roadmap, read by Pono and the agent.\nversion: 1\nproject: ${JSON.stringify(project.name)}\nphases: []\n`,
    },
    {
      path: 'DECISIONS.md',
      content: `# Decisions\n\nOne entry per choice that matters, newest last: « ## D-NNN — title (date, spec) », then context, decision and why.\n`,
    },
    {
      path: 'LEARNINGS.md',
      content: `# Lessons\n\nOne entry per lesson worth keeping, newest last: « ## date · spec », then what happened and what to do next time.\n`,
    },
    { path: 'AGENTS.md', content: agentsGuide(project.name) },
    { path: '.gitignore', content: 'node_modules/\n.env\n.env.*\n!.env.example\ndist/\n' },
  ];
}

/**
 * The guide every coding agent reads first (spec 014): the same for any assistant or agent. Pono
 * gives the same method in its instructions; this file keeps it in the repository.
 */
export function agentsGuide(name: string): string {
  return [
    `# Working on ${name}`,
    '',
    'Read before coding:',
    '',
    '- `brief.md`: what the application is for.',
    '- `.pono/plan.yaml`: the roadmap, phases in order, each with its specs.',
    '- `DECISIONS.md`: choices already made. Follow them; change one only with a new entry.',
    '- `LEARNINGS.md`: lessons from earlier specs.',
    '',
    'How work happens:',
    '',
    '- One spec = one branch = one pull request to `staging`. `main` is production: it changes only',
    "  on the person's word.",
    '- In the same pull request as the code: list the spec in `.pono/plan.yaml` under its phase and',
    '  mark it `done` (states: todo, in_progress, waiting, done, abandoned); one `DECISIONS.md` entry',
    '  per choice that matters; one `LEARNINGS.md` entry per lesson worth keeping.',
    '- Never change the CI workflow files: the checks belong to Pono.',
    '- Commit; never push. Never commit a secret.',
    '',
  ].join('\n');
}

/** Branches every project has: production is `main`, the person's « yes » lands on `staging`. */
export const BRANCHES = ['main', 'staging'] as const;
