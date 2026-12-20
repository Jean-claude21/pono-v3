import { z } from 'zod';

/** A reference application: the same request, rebuilt and judged at each pass (spec 024). */
export const Reference = z.object({
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  name: z.string().trim().min(3).max(80),
  idea: z.string().trim().min(3).max(300),
  request: z.string().trim().min(20).max(4000),
  criteria: z.array(z.string().trim().min(3).max(300)).min(1).max(12),
  pages: z.array(z.string().regex(/^\//)).min(1).max(4),
});
export type Reference = z.infer<typeof Reference>;

/** Checks a reference read from YAML; the problems in one sentence each. */
export function checkReference(
  value: unknown,
): { ok: true; reference: Reference } | { ok: false; problems: string[] } {
  const parsed = Reference.safeParse(value);
  if (parsed.success) return { ok: true, reference: parsed.data };
  return {
    ok: false,
    problems: parsed.error.issues.map(
      (issue) => `${issue.path.join('.') || 'reference'}: ${issue.message}`,
    ),
  };
}

export const AXES = ['design', 'clarity', 'fidelity', 'phone'] as const;
export type Axis = (typeof AXES)[number];
export type Scores = Record<Axis, number> & { total: number; why: string };

/** Which version hides behind A and B: drawn at random, given back after the answer. */
export interface Letters {
  A: 'new' | 'previous';
  B: 'new' | 'previous';
}

export function drawLetters(random: () => number = Math.random): Letters {
  return random() < 0.5 ? { A: 'new', B: 'previous' } : { A: 'previous', B: 'new' };
}

/**
 * What the blind judge is told: the request and, for each version under its letter, its captures.
 * It never learns which version is the new one.
 */
export function judgePrompt(reference: Reference, versions: readonly ('A' | 'B')[]): string {
  const both = versions.length === 2;
  return [
    'You are a judge, separate from the agent that built these applications. You see only the request below and captures of the application' +
      (both
        ? ', in two versions, A and B, built from the same request. You do not know how either was made.'
        : '.'),
    'Score each version from 0 to 10 on four axes: design (visual quality, hierarchy, finish), clarity (one understands what to do and where), fidelity (what the request asks is there, nothing invented), phone (the phone captures read well, nothing overflows).',
    'Judge only against the request: never blame what it asked for, never reward extras it did not ask for. Do not run commands, read files or use tools.',
    'Write each reason in one short sentence, in the language of the request.',
    '',
    'Request:',
    reference.request,
    '',
    'Answer with only a JSON object, nothing before or after it:',
    both
      ? '{"A": {"design": 7, "clarity": 7, "fidelity": 7, "phone": 7, "why": "…"}, "B": {…}, "better": "A" | "B" | "same"}'
      : '{"A": {"design": 7, "clarity": 7, "fidelity": 7, "phone": 7, "why": "…"}}',
  ].join('\n');
}

const score = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(10, Math.max(0, Math.round(n * 10) / 10)) : null;
};

function readScores(value: unknown): Scores | null {
  const v = (value ?? {}) as Record<string, unknown>;
  const axes = AXES.map((axis) => score(v[axis]));
  if (axes.some((a) => a === null)) return null;
  const [design, clarity, fidelity, phone] = axes as number[];
  return {
    design: design!,
    clarity: clarity!,
    fidelity: fidelity!,
    phone: phone!,
    total: Math.round(((design! + clarity! + fidelity! + phone!) / 4) * 10) / 10,
    why: String(v.why ?? '')
      .trim()
      .slice(0, 400),
  };
}

export interface Judgement {
  current: Scores;
  previous: Scores | null;
  better: 'new' | 'previous' | 'same' | null;
}

/**
 * The judge's answer read and the letters given back: the new version's scores, the previous one's,
 * and which the judge preferred. `null` when the answer cannot be read.
 */
export function readJudgement(text: string, letters: Letters | null): Judgement | null {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
  const A = readScores(parsed.A);
  if (!letters) return A ? { current: A, previous: null, better: null } : null;
  const B = readScores(parsed.B);
  if (!A || !B) return null;
  const byVersion = { [letters.A]: A, [letters.B]: B } as Record<'new' | 'previous', Scores>;
  const better =
    parsed.better === 'A' ? letters.A : parsed.better === 'B' ? letters.B : ('same' as const);
  return { current: byVersion.new, previous: byVersion.previous, better };
}

/** « Going down »: the new version loses a point or more, or the judge prefers the previous one. */
export function goingDown(judgement: Judgement): boolean {
  if (!judgement.previous) return false;
  return judgement.better === 'previous' || judgement.current.total <= judgement.previous.total - 1;
}
