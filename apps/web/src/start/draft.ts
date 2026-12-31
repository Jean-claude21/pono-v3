import {
  askedIn,
  nameIn,
  sheetFor,
  understand,
  type Answer,
  type ObjectiveSheet,
  type ProjectLevel,
  type ProjectObjective,
} from '@pono/contracts';

/** What the person said so far: kept in this tab, so a reload loses nothing (spec 072, C13). */
export interface Draft {
  step: 'tell' | 'ask' | 'check';
  idea: string;
  /** The sheet the person took over the one Pono chose. */
  sheet: string | null;
  answers: (Answer | null)[];
  /** Null: nobody touched the name, the one read in the sentence stands. */
  name: string | null;
  /** Null: the goal the answers lead to; « own »: the person's words. */
  goal: string | null;
  wish: string;
  target: string | null;
  /** Null: the criteria Pono reads; a list once the person changed them. */
  criteria: { text: string; mine: boolean }[] | null;
  /** The guards the person took away. */
  dropped: string[];
  /** The tools they prefer, by the tool's id in the sheet. */
  prefer: Record<string, string>;
  level: ProjectLevel;
  starter: 'app' | 'none';
}

export const OWN = 'own';
export const EMPTY: Draft = {
  step: 'tell',
  idea: '',
  sheet: null,
  answers: [],
  name: null,
  goal: null,
  wish: '',
  target: null,
  criteria: null,
  dropped: [],
  prefer: {},
  level: 'launch',
  starter: 'app',
};

type Lang = 'fr' | 'en';

export function sheetOf(draft: Draft, sheets: readonly ObjectiveSheet[]) {
  const chosen = sheets.find((s) => s.id === draft.sheet);
  return chosen ? { sheet: chosen, sure: true } : sheetFor(sheets, draft.idea);
}

/** The summary: what Pono understood, with everything the person changed. */
export function readDraft(draft: Draft, sheet: ObjectiveSheet, lang: Lang) {
  const success = sheet.questions.findIndex((q) => q.id === 'success');
  const said = draft.answers[success];
  const own = said && 'text' in said ? said.text : '';
  const goalId = draft.goal ?? (own ? OWN : null);
  const read = understand(
    sheet,
    draft.answers.map((a) => a ?? undefined),
    lang,
    goalId && goalId !== OWN ? goalId : undefined,
  );
  const criteria = draft.criteria ?? [
    ...askedIn(draft.idea).map((text) => ({ text, mine: true })),
    ...read.criteria.map((text) => ({ text, mine: false })),
  ];
  return {
    ...read,
    own: goalId === OWN,
    wish: draft.wish || own,
    guards: read.guards.filter((g) => !draft.dropped.includes(g.id)),
    criteria,
    name: draft.name ?? nameIn(draft.idea),
    target: draft.target ?? String(read.goal.target),
  };
}

/** The first question still without an answer; null once they are all said. */
export const nextQuestion = (draft: Draft, sheet: ObjectiveSheet): number | null => {
  const at = sheet.questions.findIndex((_, i) => !draft.answers[i]);
  return at < 0 ? null : at;
};

/** Another answer changes what follows from it: the goal and the target are read again. */
export function answered(draft: Draft, sheet: ObjectiveSheet, at: number, answer: Answer): Draft {
  const answers = sheet.questions.map((_, i) => (i === at ? answer : (draft.answers[i] ?? null)));
  const next = { ...draft, answers, goal: null, target: null, dropped: [] };
  return { ...next, step: nextQuestion(next, sheet) === null ? 'check' : 'ask' };
}

/** « Choose for me » for every question left: the first answer is the one advised. */
export const advised = (draft: Draft, sheet: ObjectiveSheet): Draft => ({
  ...draft,
  answers: sheet.questions.map((_, i) => draft.answers[i] ?? { option: 0 }),
  step: 'check',
});

export function objectiveOf(draft: Draft, sheet: ObjectiveSheet, lang: Lang): ProjectObjective {
  const read = readDraft(draft, sheet, lang);
  const target = Number(read.target.replace(',', '.'));
  return {
    lang,
    sheet: sheet.id,
    goal: read.own ? null : read.goal.id,
    wish: read.own ? read.wish : '',
    target: read.own || read.target.trim() === '' || !Number.isFinite(target) ? null : target,
    answers: sheet.questions.flatMap((q, i) => {
      const said = draft.answers[i];
      const answer = !said ? '' : 'text' in said ? said.text : q.options[said.option]?.label[lang];
      return answer ? [{ question: q.ask[lang], answer }] : [];
    }),
    criteria: read.criteria.filter((c) => c.text.trim()),
    guards: read.guards.map((g) => g.id),
    tools: read.tools.flatMap((t) => {
      const use = draft.prefer[t.id]?.trim();
      return use ? [{ for: t.for[lang], use }] : [];
    }),
  };
}
