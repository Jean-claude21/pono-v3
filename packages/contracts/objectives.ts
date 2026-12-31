import { z } from 'zod';
import type { ToolCategory } from './index.ts';

/**
 * An objective sheet (spec 072): from what a person wants to obtain to what is built, counted,
 * improved and watched. Data only; adding one is adding a file in `features/objectives/base`.
 */
const line = (max: number) => z.string().trim().min(1).max(max);
const both = (max: number) => z.strictObject({ fr: line(max), en: line(max) });
const Id = z.string().regex(/^[a-z][a-z0-9-]{0,39}$/, 'lowercase letters, digits and dashes');
/** `source:key`, as the measures name them: `app:signups`, `pono:faults`, `audience:visitors`. */
const MeasureRef = z
  .string()
  .regex(/^(app|pono|audience):[a-z][a-z0-9_]{0,39}$/, 'app:…, pono:… or audience:…');

/** What the application counts by itself, and how: written for the agent that builds it. */
const Counted = z.strictObject({
  key: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/),
  name: both(60),
  unit: z.enum(['count', 'share', 'seconds', 'money']),
  better: z.enum(['up', 'down']),
  how: both(300),
});

/** What the person can choose to improve: a figure, what people say, or what breaks. */
export const GOAL_KINDS = ['figure', 'feedback', 'fault'] as const;
const SheetGoal = z.strictObject({
  id: Id,
  kind: z.enum(GOAL_KINDS),
  measure: MeasureRef,
  name: both(80),
  better: z.enum(['up', 'down']),
  unit: z.enum(['count', 'share', 'seconds', 'money']),
  /** The first target advised, in the unit's own words: 3 is 3 % for a share. */
  target: z.number().min(0).max(1_000_000),
  days: z.union([z.literal(7), z.literal(30)]).default(7),
  guards: z.array(Id).min(1).max(3),
});

const Option = z.strictObject({
  label: both(80),
  /** The goal this answer leads to. */
  goal: Id.optional(),
  /** The tools this answer makes necessary. */
  needs: z.array(Id).max(3).default([]),
  /** The checks this answer adds. */
  criteria: z.array(both(200)).max(4).default([]),
});
const Question = z.strictObject({
  id: z.enum(['audience', 'action', 'success', 'scope']),
  ask: both(120),
  /** Why the first answer is the one advised. */
  why: both(200),
  options: z.array(Option).min(2).max(4),
});

export const ObjectiveSheet = z
  .strictObject({
    version: z.literal(1),
    id: Id,
    label: both(60),
    /** What is built, as a sentence begins. */
    build: both(120),
    /** Words that point to this sheet, without accents, in lowercase. */
    words: z.strictObject({
      fr: z.array(line(40)).max(40),
      en: z.array(line(40)).max(40),
    }),
    /** The method that frames the work (spec 015). */
    method: z.string().max(40),
    questions: z.array(Question).min(1).max(3, 'three questions at most'),
    goals: z.array(SheetGoal).min(1).max(5),
    /** What must not get worse while the goal is worked on: the test of a loop (spec 042). */
    guards: z
      .array(
        z.strictObject({
          id: Id,
          measure: MeasureRef,
          test: z.enum(['above', 'below', 'rises', 'falls']),
          value: z.number().min(0),
          says: both(120),
        }),
      )
      .min(1)
      .max(6),
    /** What helps to choose the next change, never a goal by itself. */
    hints: z.array(MeasureRef).max(8).default([]),
    counts: z.array(Counted).min(1).max(8),
    tools: z
      .array(
        z.strictObject({
          id: Id,
          category: z.enum(['hosting', 'database', 'email', 'payment', 'errors', 'audience']),
          for: both(60),
          when: both(160),
          /** Always there, or only once an answer asks for it. */
          always: z.boolean().default(false),
        }),
      )
      .max(6)
      .default([]),
    rhythm: z.strictObject({
      days: z.union([z.literal(7), z.literal(30)]),
      tries: z.number().int().min(1).max(12),
      /** Under this much, a period says nothing: Pono waits longer. */
      least: z.strictObject({ measure: MeasureRef, value: z.number().int().min(1) }),
    }),
    criteria: z.array(both(200)).min(1).max(8),
    /** What the agent may change to move the goal. */
    levers: z.array(both(120)).min(1).max(8),
  })
  .superRefine((sheet, ctx) => {
    const wrong = (message: string, path: (string | number)[]) =>
      ctx.addIssue({ code: 'custom', message, path });
    const goals = new Set(sheet.goals.map((g) => g.id));
    const guards = new Set(sheet.guards.map((g) => g.id));
    const tools = new Set(sheet.tools.map((t) => t.id));
    const counted = new Set(sheet.counts.map((c) => `app:${c.key}`));
    const known = (ref: string) => !ref.startsWith('app:') || counted.has(ref);
    sheet.goals.forEach((goal, i) => {
      if (!known(goal.measure)) wrong(`nothing counts ${goal.measure}`, ['goals', i, 'measure']);
      goal.guards.forEach((id, j) => {
        if (!guards.has(id)) wrong(`no guard ${id}`, ['goals', i, 'guards', j]);
      });
    });
    sheet.guards.forEach((guard, i) => {
      if (!known(guard.measure)) wrong(`nothing counts ${guard.measure}`, ['guards', i, 'measure']);
    });
    if (!known(sheet.rhythm.least.measure))
      wrong(`nothing counts ${sheet.rhythm.least.measure}`, ['rhythm', 'least', 'measure']);
    sheet.questions.forEach((question, i) =>
      question.options.forEach((option, j) => {
        if (option.goal && !goals.has(option.goal))
          wrong(`no goal ${option.goal}`, ['questions', i, 'options', j, 'goal']);
        option.needs.forEach((id) => {
          if (!tools.has(id)) wrong(`no tool ${id}`, ['questions', i, 'options', j, 'needs']);
        });
      }),
    );
  });
export type ObjectiveSheet = z.infer<typeof ObjectiveSheet>;
export type SheetGoal = ObjectiveSheet['goals'][number];

export const ObjectivesResponse = z.object({ sheets: z.array(ObjectiveSheet) });
export type ObjectivesResponse = z.infer<typeof ObjectivesResponse>;

/** What the person agreed (spec 072), kept with the project and written in its repository. */
export const ProjectObjective = z.object({
  /** The language it was agreed in: the files and the first spec are written in it. */
  lang: z.enum(['fr', 'en']).default('fr'),
  sheet: Id,
  /** Null when what they want has no figure yet: their words say it. */
  goal: Id.nullable(),
  /** What will show that it works, in their words, when no goal of the sheet says it. */
  wish: z.string().trim().max(300).default(''),
  target: z.number().min(0).max(1_000_000).nullable().default(null),
  answers: z
    .array(z.object({ question: line(200), answer: line(300) }))
    .max(3)
    .default([]),
  criteria: z
    .array(z.object({ text: line(300), mine: z.boolean() }))
    .max(20)
    .default([]),
  /** The guards kept; null: those of the goal. */
  guards: z.array(Id).max(3).nullable().default(null),
  /** « To count sign-ups, use this »: what the person prefers, in their words. */
  tools: z
    .array(z.object({ for: line(60), use: line(120) }))
    .max(6)
    .default([]),
});
export type ProjectObjective = z.infer<typeof ProjectObjective>;

/** What the person gives of their style, just before the mockup (spec 072): all of it optional. */
export const MockupStyle = z.object({
  colour: z.string().trim().max(60).optional(),
  site: z
    .url({ protocol: /^https?$/ })
    .max(300)
    .optional(),
  words: z.string().trim().max(600).optional(),
});
export type MockupStyle = z.infer<typeof MockupStyle>;

/** A first name for the project, from « my … » in the sentence; empty when it says none. */
export function nameIn(idea: string): string {
  const found =
    /(?:^|[\s’'])(?:mon|ma|mes|notre|nos|my|our)\s+([\p{L}\p{N}’'-]+(?:\s+(?:de|du|des|d’|d'|of|for|la|le)?\s*[\p{L}\p{N}’'-]+){0,2})/iu.exec(
      idea,
    )?.[1] ?? '';
  const words = found.split(/\s+/);
  while (
    words.length > 1 &&
    /^(en|et|sur|pour|avec|qui|que|de|du|des|la|le|a|à|on|and|with|that|online|for|of|to)$/i.test(
      words.at(-1)!,
    )
  )
    words.pop();
  const name = words.join(' ').slice(0, 60);
  return name ? name[0]!.toUpperCase() + name.slice(1) : '';
}

export const flat = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, ' ')
    .toLowerCase();

/** The sheet of last resort: what no other recognises. */
export const GENERAL = 'other';

/**
 * The sheet an idea points to: the one with the most of its words in the sentence. `sure` is false
 * when none has any, and the person is told so.
 */
export function sheetFor(
  sheets: readonly ObjectiveSheet[],
  idea: string,
): { sheet: ObjectiveSheet; sure: boolean } | null {
  const said = ` ${flat(idea).replace(/[^a-z0-9]+/g, ' ')} `;
  const scored = sheets
    .map((sheet) => ({
      sheet,
      score: new Set(
        [...sheet.words.fr, ...sheet.words.en].map(flat).filter((w) => said.includes(` ${w}`)),
      ).size,
    }))
    .sort((a, b) => b.score - a.score);
  const best = scored[0];
  if (best && best.score > 0) return { sheet: best.sheet, sure: true };
  const general = sheets.find((s) => s.id === GENERAL) ?? sheets[0];
  return general ? { sheet: general, sure: false } : null;
}

const ASKED = {
  fr: /\b(doit|doivent|faut|veux que|voudrais que|interdit|jamais|obligatoire)\b/,
  en: /\b(must|should|needs? to|have to|has to|want it to|never|required)\b/,
};
/** The sentences where the person already asks for something precise: kept word for word. */
export function askedIn(idea: string): string[] {
  return idea
    .split(/(?<=[.!?\n])\s+|\n+/)
    .map((s) => s.trim().replace(/[.;]+$/, ''))
    .filter((s) => s.length >= 8 && s.length <= 300)
    .filter((s) => ASKED.fr.test(flat(s)) || ASKED.en.test(flat(s)))
    .slice(0, 6);
}

export type Answer = { option: number } | { text: string };
type Lang = 'fr' | 'en';

/** What Pono understood: the sheet, once the person answered. */
export interface Understood {
  goal: SheetGoal;
  /** The goal advised comes first, whatever was chosen. */
  goals: SheetGoal[];
  guards: ObjectiveSheet['guards'];
  tools: (ObjectiveSheet['tools'][number] & { category: ToolCategory })[];
  counts: ObjectiveSheet['counts'];
  criteria: string[];
}

export function understand(
  sheet: ObjectiveSheet,
  answers: readonly (Answer | undefined)[],
  lang: Lang,
  goalId?: string,
): Understood {
  const chosen = sheet.questions.flatMap((question, i) => {
    const answer = answers[i];
    const option = answer && 'option' in answer ? question.options[answer.option] : undefined;
    return option ? [option] : [];
  });
  const wanted = goalId ?? chosen.filter((o) => o.goal).at(-1)?.goal;
  const goal = sheet.goals.find((g) => g.id === wanted) ?? sheet.goals[0]!;
  const guards = sheet.guards.filter((g) => goal.guards.includes(g.id));
  const needed = new Set(chosen.flatMap((o) => o.needs));
  const used = new Set([
    goal.measure,
    sheet.rhythm.least.measure,
    ...guards.map((g) => g.measure),
    ...sheet.hints,
  ]);
  return {
    goal,
    goals: sheet.goals,
    guards,
    tools: sheet.tools.filter((t) => t.always || needed.has(t.id)),
    counts: sheet.counts.filter((c) => used.has(`app:${c.key}`)),
    criteria: [
      ...new Set([...chosen.flatMap((o) => o.criteria), ...sheet.criteria].map((c) => c[lang])),
    ],
  };
}
