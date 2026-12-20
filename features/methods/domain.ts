import { MethodFile, type ParsedYaml } from '@pono/contracts';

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
  const titles = new Set<string>();
  for (const phase of method.phases) {
    const key = phase.title.toLowerCase();
    if (titles.has(key)) problems.push(`The phase « ${phase.title} » is written twice.`);
    titles.add(key);
  }
  return { method, problems };
}

/** How the assistant frames an idea with a method (the same for every method). */
export const FRAMING_STEPS = [
  'Ask only the questions the idea leaves open, in one message (five at most; none if the idea is already precise).',
  "Then show the brief in five short lines (for whom, main uses, success, tone, to avoid) and the phases, in the person's language.",
  'Adjust with the person. When they agree, call start_project with name, idea, method, brief and phases (the phases below unless the person changed them).',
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
