import { PROJECT_LEVELS, ProjectObjective, type ProjectLevel } from '@pono/contracts';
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

/**
 * The steps of an import (spec 022): the repository is taken as it is, `staging` comes before
 * the files, which are written there (never on `main`, the person's production).
 */
export const IMPORT_STEPS = [
  'repository',
  'staging_branch',
  'seed',
  'ci',
  'protection',
  'database_production',
  'database_staging',
] as const satisfies readonly Step[];

export type ProjectOrigin = 'created' | 'imported';

export const stepsOf = (origin: ProjectOrigin): readonly Step[] =>
  origin === 'imported' ? IMPORT_STEPS : STEPS;

export const PROJECT_STATES = ['creating', 'ready', 'failed'] as const;
export type ProjectState = (typeof PROJECT_STATES)[number];

const answer = z.string().trim().max(600);

/** The answers of the framing (spec 015): each optional, none required. */
export const ProjectBrief = z.object({
  audience: answer.optional(),
  uses: z.array(z.string().trim().min(1).max(200)).max(15).optional(),
  success: answer.optional(),
  tone: answer.optional(),
  avoid: answer.optional(),
});
export type ProjectBrief = z.infer<typeof ProjectBrief>;

/** A phase of the first plan, as the person agreed it in the chat. */
export const PhaseInput = z.object({
  title: z.string().trim().min(1).max(100),
  exit: z.string().trim().max(300).optional(),
  specs: z.array(z.string().trim().min(1).max(150)).max(15).default([]),
});
export type PhaseInput = z.infer<typeof PhaseInput>;

/** What the person gives to create a project; the framing is optional (spec 015). */
/** The person's own database account for this project (spec 038d); absent, Pono's. */
const OwnDatabase = z.object({ tool: z.uuid(), place: z.string().max(200).nullish() });

export const NewProject = z.object({
  name: z.string().trim().min(2).max(60),
  idea: z.string().trim().max(2000).default(''),
  /** The id of a base method or of one of the person's own (spec 015). */
  method: z.string().trim().max(40).optional(),
  /** What version 1 is for (spec 061). */
  level: z.enum(PROJECT_LEVELS).optional(),
  brief: ProjectBrief.optional(),
  /** What the person wants to obtain, agreed in the conversation (spec 072). */
  objective: ProjectObjective.optional(),
  phases: z.array(PhaseInput).max(12).optional(),
  /** What the repository starts from (spec 023): Pono's application starter, or nothing. */
  starter: z.enum(['app', 'none']).default('app'),
  /** Null: Pono's. Nothing said: the person's stack decides (spec 046). */
  database: OwnDatabase.nullish(),
});
export type NewProject = z.infer<typeof NewProject>;

export type ProjectStarter = 'app' | 'none';

/**
 * The first files of a created project (spec 023): Pono's files, then the starter's. The starter's
 * `.gitignore` replaces Pono's short one and its part of AGENTS.md is added to Pono's guide.
 */
export function withStarter(
  pono: { path: string; content: string }[],
  starter: { files: { path: string; content: string }[]; agents: string } | null,
): { path: string; content: string }[] {
  if (!starter) return pono;
  const fromStarter = new Map(starter.files.map((f) => [f.path, f.content]));
  const merged = pono
    .filter((f) => f.path !== '.gitignore' || !fromStarter.has('.gitignore'))
    .map((f) => (f.path === 'AGENTS.md' ? { ...f, content: f.content + starter.agents } : f));
  const taken = new Set(merged.map((f) => f.path));
  return [...merged, ...starter.files.filter((f) => !taken.has(f.path))];
}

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
export function nextStep(
  done: ReadonlySet<string>,
  origin: ProjectOrigin = 'created',
): Step | null {
  return stepsOf(origin).find((step) => !done.has(step)) ?? null;
}

/** What the person gives to import a repository (spec 022): `owner/name`, or a name of their own. */
export const ImportProject = z.object({
  repository: z
    .string()
    .trim()
    .regex(/^(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/)?[A-Za-z0-9._-]{1,100}$/),
  idea: z.string().trim().max(500).default(''),
  method: z.string().trim().max(40).optional(),
  database: OwnDatabase.nullish(),
});
export type ImportProject = z.infer<typeof ImportProject>;

/** What the person writes to delete a project (spec 022b): its name, and whether the repository goes. */
export const DeleteProject = z.object({
  confirm: z.string().trim().max(100),
  repository: z.boolean().default(false),
});

/** Pono's files an imported repository lacks (C4): never README or .gitignore, never one present. */
export function missingFiles(
  project: { name: string; idea: string; frame?: ProjectFrame | null },
  present: readonly string[],
): { path: string; content: string }[] {
  const have = new Set(present.map((p) => p.toLowerCase()));
  return startingFiles(project).filter(
    (f) => f.path !== 'README.md' && f.path !== '.gitignore' && !have.has(f.path.toLowerCase()),
  );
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

/** The framing kept with the project until its files are written (spec 015, C7). */
export interface ProjectFrame {
  /** What version 1 is for (spec 061), with the method's words when there is one. */
  level?: { id: ProjectLevel; for: string | null; leavesOut: string | null } | null;
  /** The method chosen, as it was when the project started: copied to `.pono/method.yaml`. */
  method: { id: string; label: string; text: string } | null;
  brief: ProjectBrief;
  phases: PhaseInput[];
  /** What the person wants to obtain (spec 072). */
  objective?: ProjectObjective | null;
}

const LEVEL_NAME: Record<ProjectLevel, string> = {
  trial: 'Trial: something to look at and try, with sample data marked as such.',
  launch: 'Launch: real people use it.',
  full: 'Full product: the launch, then what comes after it.',
};

/** What version 1 is for, for the agent: how far to go, never how careful to be. */
function ambitionText(level: ProjectFrame['level']): string | undefined {
  if (!level) return undefined;
  return [
    LEVEL_NAME[level.id],
    ...(level.for ? [`- For: ${level.for}`] : []),
    ...(level.leavesOut ? [`- Left out for now: ${level.leavesOut}`] : []),
    '- Design, security and tests are the same at every level.',
  ].join('\n');
}

const SCOPING = '## Scoping\n\nWritten with the person when the project is scoped.\n';

/** The sections of the brief, in order; an answer left out has none. */
function briefSections(frame: ProjectFrame): [string, string][] {
  const { brief } = frame;
  const all: [string, string | undefined][] = [
    ['What version 1 is for', ambitionText(frame.level)],
    ['Method', frame.method?.label],
    ['For whom', brief.audience],
    ['Main uses', brief.uses?.length ? brief.uses.map((u) => `- ${u}`).join('\n') : undefined],
    ['Success', brief.success],
    ['Tone and style', brief.tone],
    ['To avoid', brief.avoid],
  ];
  return all.filter((s): s is [string, string] => Boolean(s[1]));
}

/**
 * A brief already written, with the answers given since (spec 061): an answer takes the place of the
 * section of its name, everything else stays as it is.
 */
export function mergeBrief(text: string, frame: ProjectFrame): string {
  let next = text.replace(SCOPING, '').trimEnd();
  for (const [title, body] of briefSections(frame)) {
    const lines = next.split('\n');
    const at = lines.findIndex((l) => l.trim().toLowerCase() === `## ${title.toLowerCase()}`);
    if (at < 0) {
      next = `${next}\n\n## ${title}\n\n${body}`;
      continue;
    }
    const after = lines.findIndex((l, i) => i > at && /^#{1,2} /.test(l));
    const rest = after < 0 ? [] : ['', ...lines.slice(after)];
    next = [...lines.slice(0, at + 1), '', body, ...rest].join('\n');
  }
  return `${next.trimStart()}\n`;
}

/** `brief.md`: the idea, then each answer given; an answer left out writes no section. */
export function briefText(idea: string, frame: ProjectFrame | null): string {
  if (!frame) return `# Brief\n\n## Idea\n\n${idea}\n\n${SCOPING}`;
  return [
    '# Brief',
    '',
    ...[['Idea', idea] as const, ...briefSections(frame)]
      .filter(([, text]) => text)
      .flatMap(([title, text]) => [`## ${title}`, '', text, '']),
  ].join('\n');
}

/** `.pono/plan.yaml` version 1: the phases agreed, every spec still to do. */
export function planText(name: string, phases: readonly PhaseInput[]): string {
  const q = (value: string) => JSON.stringify(value);
  const lines = [
    "# The project's roadmap, read by Pono and the agent.",
    'version: 1',
    `project: ${q(name)}`,
  ];
  if (!phases.length) return [...lines, 'phases: []', ''].join('\n');
  lines.push('phases:');
  phases.forEach((phase, i) => {
    lines.push(`  - id: ${q(`p${i + 1}`)}`, `    title: ${q(phase.title)}`);
    if (phase.exit) lines.push(`    exit: ${q(phase.exit)}`);
    if (!phase.specs.length) {
      lines.push('    specs: []');
      return;
    }
    lines.push('    specs:');
    phase.specs.forEach((spec, j) =>
      lines.push(
        `      - id: ${q(`p${i + 1}.${j + 1}`)}`,
        `        name: ${q(spec)}`,
        '        state: todo',
      ),
    );
  });
  return [...lines, ''].join('\n');
}

/** The files of the first commit: what the agent and the chat read first. */
export function startingFiles(project: {
  name: string;
  idea: string;
  frame?: ProjectFrame | null;
}): { path: string; content: string }[] {
  const idea = project.idea || '—';
  return [
    { path: 'README.md', content: `# ${project.name}\n\n${idea}\n` },
    { path: 'brief.md', content: briefText(idea, project.frame ?? null) },
    { path: '.pono/plan.yaml', content: planText(project.name, project.frame?.phases ?? []) },
    ...(project.frame?.method
      ? [{ path: '.pono/method.yaml', content: project.frame.method.text }]
      : []),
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
    '- `.pono/objective.yaml`, when it is there: what the person wants to obtain, what must not get worse,',
    '  and what the application counts. Build for it; never change it.',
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
