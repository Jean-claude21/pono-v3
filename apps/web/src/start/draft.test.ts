import { describe, expect, it } from 'vitest';
import { nameIn, ObjectiveSheet } from '@pono/contracts';
import { advised, answered, EMPTY, objectiveOf, readDraft, sheetOf, type Draft } from './draft.ts';

const both = (text: string) => ({ fr: text, en: text });
const goal = (id: string, measure: string, target: number) => ({
  id,
  kind: 'figure',
  measure,
  name: both(id),
  better: 'up',
  unit: 'share',
  target,
  guards: ['no-fault', 'few-problems'],
});
const guard = (id: string) => ({
  id,
  measure: 'pono:faults',
  test: 'above',
  value: 0,
  says: both(id),
});
/** A sheet of its own: the console never reads the server's files. */
const sheets = [
  ObjectiveSheet.parse({
    version: 1,
    id: 'signups',
    label: both('Inscriptions'),
    build: both('Une page'),
    words: { fr: ['cours'], en: [] },
    method: 'showcase',
    questions: [
      { id: 'audience', ask: both('Qui'), why: both('w'), options: ['a', 'b'] },
      { id: 'action', ask: both('Quoi'), why: both('w'), options: ['s\u2019inscrire', 'payer'] },
      { id: 'success', ask: both('Signe'), why: both('w'), options: ['plus', 'avis'] },
    ].map((q, i) => ({
      ...q,
      options: q.options.map((label, j) => ({
        label: both(label),
        ...(i === 1 && j === 1 ? { goal: 'payments' } : {}),
      })),
    })),
    goals: [goal('signups', 'app:signups', 3), goal('payments', 'app:payments', 1)],
    guards: [guard('no-fault'), guard('few-problems')],
    counts: ['signups', 'payments'].map((key) => ({
      key,
      name: both(key),
      unit: 'share',
      better: 'up',
      how: both(key),
    })),
    tools: [
      {
        id: 'hosting',
        category: 'hosting',
        for: both('Mettre en ligne'),
        when: both('Avant'),
        always: true,
      },
    ],
    rhythm: { days: 7, tries: 6, least: { measure: 'app:signups', value: 100 } },
    criteria: [both('Se lit sur téléphone')],
    levers: [both('Le titre')],
  }),
];
const IDEA =
  'Je veux une page qui vend mon cours de couture en ligne. Le prix doit être clair sur téléphone.';
const told: Draft = { ...EMPTY, idea: IDEA };
const { sheet } = sheetOf(told, sheets)!;

describe('the conversation of a new project', () => {
  it('reads a name in the sentence, and none when there is none', () => {
    expect(nameIn(IDEA)).toBe('Cours de couture');
    expect(nameIn('Une application de quiz')).toBe('');
  });

  it('asks three questions, then sums up; skipping takes the advised answers (C3)', () => {
    let draft = answered(told, sheet, 0, { option: 1 });
    expect(draft.step).toBe('ask');
    draft = answered(draft, sheet, 1, { option: 0 });
    draft = answered(draft, sheet, 2, { option: 0 });
    expect(draft.step).toBe('check');
    expect(advised(told, sheet).answers).toEqual([{ option: 0 }, { option: 0 }, { option: 0 }]);
  });

  it('follows an answer about the goal, and forgets the target of the former one (C6)', () => {
    const draft = answered({ ...told, target: '9' }, sheet, 1, { option: 1 });
    const read = readDraft(draft, sheet, 'fr');
    expect([read.goal.id, read.target]).toEqual(['payments', '1']);
  });

  it('keeps the person’s own sign in their words, without inventing a figure (C5)', () => {
    const draft = answered(told, sheet, 2, { text: 'Mes élèves finissent leur robe' });
    expect(objectiveOf(draft, sheet, 'fr')).toMatchObject({
      goal: null,
      wish: 'Mes élèves finissent leur robe',
      target: null,
    });
  });

  it('sends what was changed: criteria, guards, tools and target (C4)', () => {
    const draft: Draft = {
      ...advised(told, sheet),
      target: '4,5',
      dropped: ['few-problems'],
      prefer: { hosting: ' Mon serveur ' },
    };
    const sent = objectiveOf(draft, sheet, 'fr');
    expect(sent.criteria[0]).toEqual({ text: 'Le prix doit être clair sur téléphone', mine: true });
    expect(sent.target).toBe(4.5);
    expect(sent.guards).not.toContain('few-problems');
    expect(sent.tools).toEqual([{ for: 'Mettre en ligne', use: 'Mon serveur' }]);
  });
});
