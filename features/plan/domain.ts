import { PlanFile, type ParsedYaml } from '@pono/contracts';
import { dateProblems, planKey } from './domain-roadmap.ts';

/** The plan files of a project, at the root of its repository (spec 014, D-026). */
export const PLAN_FILES = {
  brief: 'brief.md',
  plan: '.pono/plan.yaml',
  decisions: 'DECISIONS.md',
  learnings: 'LEARNINGS.md',
  agents: 'AGENTS.md',
  method: '.pono/method.yaml',
} as const;
export type PlanFileKey = keyof typeof PLAN_FILES;
export const PLAN_FILE_KEYS = Object.keys(PLAN_FILES) as PlanFileKey[];

export type { ParsedYaml };

export interface PlanCheck {
  plan: PlanFile | null;
  /** Each problem in one sentence, for the person, the agent and the pull request. */
  problems: string[];
}

const FINISHED = new Set(['done', 'abandoned']);

function where(path: readonly PropertyKey[]): string {
  const parts: string[] = [];
  for (let i = 0; i < path.length; i += 1) {
    const key = path[i];
    const next = path[i + 1];
    if ((key === 'phases' || key === 'specs') && typeof next === 'number') {
      parts.push(`${key === 'phases' ? 'phase' : 'spec'} ${next + 1}`);
      i += 1;
    } else parts.push(`field ${String(key)}`);
  }
  return parts.join(', ') || 'the file';
}

/** Checks a read plan: its shape, then what a schema does not say (an id used twice). */
export function checkPlan(parsed: ParsedYaml): PlanCheck {
  if (!parsed.ok)
    return {
      plan: null,
      problems: [
        `The YAML cannot be read${parsed.line ? ` (line ${parsed.line})` : ''}: ${parsed.message}`,
      ],
    };
  const result = PlanFile.safeParse(parsed.value);
  if (!result.success)
    return {
      plan: null,
      problems: result.error.issues.map((issue) => `${where(issue.path)}: ${issue.message}`),
    };
  const plan = result.data;
  const problems: string[] = dateProblems(plan);
  const seen = (kind: string, ids: string[]) => {
    const once = new Set<string>();
    for (const id of ids) {
      if (once.has(id)) problems.push(`The ${kind} id « ${id} » is used twice.`);
      once.add(id);
    }
  };
  seen(
    'phase',
    plan.phases.map((p) => p.id),
  );
  seen(
    'spec',
    plan.phases.flatMap((p) => p.specs.map((s) => s.id)),
  );
  const ids = new Set(plan.phases.flatMap((p) => p.specs.map((s) => planKey(s.id))));
  for (const spec of plan.phases.flatMap((p) => p.specs))
    for (const id of spec.after)
      if (!ids.has(planKey(id)) || planKey(id) === planKey(spec.id))
        problems.push(
          `The spec « ${spec.id} » waits after « ${id} », which is no other spec of the plan.`,
        );
  return { plan, problems };
}

export interface PlanSummary {
  phases: number;
  /** The first phase not finished, 1-based; null when every phase is finished or none exists. */
  current: { number: number; id: string; title: string; exit: string | null } | null;
  /** Its specs still to finish, in order. */
  next: { id: string; name: string; state: string }[];
  specs: { done: number; total: number };
}

/** Where the project is: « phase n of m ». A phase without specs is not finished. */
export function summarize(plan: PlanFile): PlanSummary {
  const index = plan.phases.findIndex(
    (p) => p.specs.length === 0 || p.specs.some((s) => !FINISHED.has(s.state)),
  );
  const phase = index >= 0 ? plan.phases[index]! : null;
  const all = plan.phases.flatMap((p) => p.specs);
  return {
    phases: plan.phases.length,
    current: phase
      ? { number: index + 1, id: phase.id, title: phase.title, exit: phase.exit ?? null }
      : null,
    next: phase
      ? phase.specs
          .filter((s) => !FINISHED.has(s.state))
          .map((s) => ({ id: s.id, name: s.name, state: s.state }))
      : [],
    specs: { done: all.filter((s) => s.state === 'done').length, total: all.length },
  };
}

/** One line for the assistant. */
export function planLine(summary: PlanSummary): string {
  if (summary.phases === 0) return 'Plan: no phase yet.';
  if (!summary.current)
    return summary.phases === 1
      ? 'Plan: its one phase is finished.'
      : `Plan: all ${summary.phases} phases are finished.`;
  const next = summary.next
    .slice(0, 3)
    .map((s) => `${s.id} « ${s.name} » (${s.state})`)
    .join(', ');
  return [
    `Plan: phase ${summary.current.number} of ${summary.phases}, « ${summary.current.title} »`,
    `${summary.specs.done}/${summary.specs.total} specs done`,
    next ? `next: ${next}` : 'no spec planned in this phase yet',
  ].join(' — ');
}

/** The titles of a Markdown journal's entries (`## …`), in the order written. */
export function entries(markdown: string): string[] {
  return markdown
    .split(/\r?\n/)
    .filter((line) => /^##\s+\S/.test(line))
    .map((line) => line.replace(/^##\s+/, '').trim());
}

/**
 * What the agent is told about the plan files, for every spec (C8). The files are its context; it
 * keeps them current in the same pull request as its code.
 */
export const AGENT_NOTE = [
  `Project files: read ${PLAN_FILES.agents}, ${PLAN_FILES.brief}, ${PLAN_FILES.plan}, ${PLAN_FILES.method}, ${PLAN_FILES.decisions} and ${PLAN_FILES.learnings} before coding, when they exist; follow the decisions already made and every requirement of the method.`,
  `In the same commits as your code: list this spec in ${PLAN_FILES.plan} under the right phase (format version 1: phases with id, title, exit and an optional milestone day, and specs with id, name, state among todo, in_progress, waiting, done, abandoned, and optional not_before and due days, after (the ids of the specs to finish before it) and tool (the outside tool the person has to connect for it); days are written YYYY-MM-DD) and mark it done (when the plan already lists it, mark that entry done and give it the spec number as id instead of adding it twice); add a phase only if the request asks for it, and never a spec that only puts the application online: that is a button of Pono. Detail the current phase only: the next ones keep a title, an exit and a few specs until their turn.`,
  `Add one entry to ${PLAN_FILES.decisions} for each choice that matters (« ## D-NNN — title (date, spec) », then context, decision, why), and one to ${PLAN_FILES.learnings} for each lesson worth keeping. Create a file that is missing.`,
].join(' ');
