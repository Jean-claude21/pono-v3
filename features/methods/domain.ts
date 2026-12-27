import { MethodFile, PROJECT_LEVELS, type ParsedYaml, type ProjectLevel } from '@pono/contracts';

export interface MethodCheck {
  method: MethodFile | null;
  /** Each problem in one sentence, for the person, the assistant and the pull request. */
  problems: string[];
}

function where(path: readonly PropertyKey[]): string {
  const parts: string[] = [];
  for (let i = 0; i < path.length; i += 1) {
    const key = path[i];
    const next = path[i + 1];
    if (typeof next === 'number') {
      const name =
        key === 'phases'
          ? 'phase'
          : key === 'questions'
            ? 'question'
            : key === 'specs'
              ? 'spec'
              : String(key);
      parts.push(`${name} ${next + 1}`);
      i += 1;
    } else parts.push(`field ${String(key)}`);
  }
  return parts.join(', ') || 'the method';
}

/** Checks a read method: its shape (the schema), then what a schema does not say. */
export function checkMethod(parsed: ParsedYaml): MethodCheck {
  if (!parsed.ok)
    return {
      method: null,
      problems: [
        `The YAML cannot be read${parsed.line ? ` (line ${parsed.line})` : ''}: ${parsed.message}`,
      ],
    };
  const result = MethodFile.safeParse(parsed.value);
  if (!result.success)
    return {
      method: null,
      problems: result.error.issues.map((issue) => `${where(issue.path)}: ${issue.message}`),
    };
  const method = result.data;
  const problems: string[] = [];
  const twice = (phases: MethodFile['phases'], at = '') => {
    const titles = new Set<string>();
    for (const phase of phases) {
      const key = phase.title.toLowerCase();
      if (titles.has(key)) problems.push(`The phase « ${phase.title} » is written twice${at}.`);
      titles.add(key);
    }
  };
  twice(method.phases);
  if (!problems.length)
    for (const level of PROJECT_LEVELS)
      if (method.levels?.[level]) twice(levelOf(method, level).phases, ` in the level ${level}`);
  return { method, problems };
}

/** A level of a method: what it is for, what it leaves out, and its phases in order. */
export interface LevelPlan {
  for: string | null;
  leavesOut: string | null;
  phases: MethodFile['phases'];
}

/**
 * How far version 1 goes at a level (spec 061). A method that says nothing of a level still has one:
 * the first phase to try, every phase to launch and beyond.
 */
export function levelOf(method: MethodFile, level: ProjectLevel): LevelPlan {
  const said = method.levels?.[level];
  const base =
    said?.phases ??
    (level === 'trial'
      ? method.phases.slice(0, 1)
      : level === 'full'
        ? levelOf(method, 'launch').phases
        : method.phases);
  return {
    for: said?.for ?? null,
    leavesOut: said?.leaves_out ?? null,
    phases: [...base, ...(said?.adds ?? [])],
  };
}

/** The question asked before any other, and how the levels are called (spec 061). */
export const LEVEL_QUESTION = [
  'First question, before any other: what is version 1 for? Show the three levels with what each leaves out, in terms of their own project, and advise one: launch unless they only want to show or try an idea (trial), or already ask for what comes after (full).',
  'Level names, in the language of the person: trial = « Essai » / « Trial », launch = « Lancement » / « Launch », full = « Produit complet » / « Full product ».',
  'The level changes how far the plan goes, never the care: design, security and tests stay the same. It says nothing of how often Pono asks for a word (autonomy). It is an advice: when they do not want to choose, or say « go », take the level you advised and go on.',
];

/** How the assistant frames an idea with a method (the same for every method). */
export const FRAMING_STEPS = [
  'Once the level is chosen, ask only the questions the idea leaves open, in one message (five at most; none if the idea is already precise).',
  "Then show the brief in five short lines (for whom, main uses, success, tone, to avoid), the phases of that level and what it leaves out, in the person's language, and ask whether to start with phase 1.",
  'Adjust with the person. When they agree, call start_project with name, idea, method, level, brief and phases (the phases of the level, written in their language, with what they changed). For a project that already exists, call plan_project with the same things instead.',
];

/**
 * How far a spec stands from its method's spec rules (spec 017): each gap in one sentence.
 * Pono never refuses a spec for a gap; the assistant says it and the person decides.
 */
export function specGaps(
  section: MethodFile['spec'] | undefined,
  spec: { criteria: readonly string[]; tasks: readonly string[] },
): string[] {
  if (!section) return [];
  const gaps: string[] = [];
  const count = (what: 'criteria' | 'tasks', n: number) => {
    const bounds = section[what];
    if (!bounds) return;
    if (bounds.min !== undefined && n < bounds.min)
      gaps.push(`The method asks for ${bounds.min} ${what} at least; this spec has ${n}.`);
    if (bounds.max !== undefined && n > bounds.max)
      gaps.push(`The method asks for ${bounds.max} ${what} at most; this spec has ${n}.`);
  };
  count('criteria', spec.criteria.length);
  count('tasks', spec.tasks.length);
  return gaps;
}
