import {
  compares,
  conditionOf,
  phraseOf,
  readingOf,
  valueFits,
  type LoopNamed,
  type LoopSentence,
  type Measure,
} from '@pono/contracts';

export { phraseOf, readingOf, valueFits };

export const MAX_LOOPS = 20;
/** Every loop is read once a day, at this full hour (UTC), all projects together. */
export const READ_HOUR = 6;
/** Under this, a percentage says nothing: from two visitors to one is « -50 % ». */
export const ENOUGH = 10;

type Lang = 'fr' | 'en';
type Both = Record<Lang, string>;
export type Named = LoopNamed;
export type Result = 'quiet' | 'met' | 'unknown' | 'small' | 'early';
export type Sentence = LoopSentence;

const DAY = 86_400_000;

/** The last daily reading that should have happened. */
export function lastReading(now: Date): Date {
  const at = new Date(now);
  at.setUTCHours(READ_HOUR, 0, 0, 0);
  return +at > +now ? new Date(+at - DAY) : at;
}
export const nextReading = (now: Date): Date => new Date(+lastReading(now) + DAY);

/** Whether what is measured since then covers the days a test needs; one already over needs no more. */
export const covers = (
  { test, days }: Pick<Sentence, 'test' | 'days'>,
  since: Date | null,
  at: Date,
): boolean =>
  test === 'above' || since === null || +at - +since >= days * DAY * (compares(test) ? 2 : 1);

/** Whether the figures meet the test; what is not known, or too small to compare, never does. */
export function resultOf(
  { test, value }: Pick<Sentence, 'test' | 'value'>,
  unit: Measure['unit'],
  now: number | null,
  before: number | null,
  covered = true,
): Result {
  if (now === null) return 'unknown';
  if (!covered) return 'early';
  if (!compares(test)) {
    const shown = unit === 'share' ? now * 100 : now;
    return (test === 'below' ? shown < value : shown > value) ? 'met' : 'quiet';
  }
  if (before === null) return 'unknown';
  if (unit === 'share' ? before <= 0 : before < ENOUGH) return 'small';
  const change = ((now - before) / before) * 100;
  return (test === 'falls' ? -change > value : change > value) ? 'met' : 'quiet';
}

/** It speaks once, then again when the figure came back, or a whole period after it was answered. */
export function maySpeak(
  loop: { armed: boolean; days: number },
  answeredAt: Date | null,
  now: Date,
): boolean {
  return loop.armed || (answeredAt !== null && +now - +answeredAt >= loop.days * DAY);
}

/** What the spec is asked: the figures as they were read, and the words of the person. */
export function requestOf(
  loop: Omit<Sentence, 'measure'>,
  named: Named,
  figures: { now: number | null; before: number | null },
  lang: Lang,
): { title: string; request: string; criteria: string[] } {
  const name = named.name[lang];
  const read = readingOf(named, figures.now, figures.before)[lang];
  const days = String(loop.days);
  if (lang === 'fr') {
    const ask = loop.ask || 'trouver ce qui l’explique dans l’application et l’améliorer';
    return {
      title: `${name}\u00a0: ${conditionOf(loop, named, 'fr')}`.slice(0, 120),
      request: `Un chiffre de l’application en ligne a déclenché une boucle écrite par la personne.\nLu sur les ${days} derniers jours\u00a0: «\u00a0${name}\u00a0» ${read}.\nCe qu’elle demande dans ce cas\u00a0: ${ask}.\nCherche d’abord dans le code et les dernières specs ce qui peut l’expliquer. Dis ce que le chiffre ne prouve pas. Change le moins possible.`,
      criteria: [
        `La demande est traitée\u00a0: ${ask}`,
        'La cause probable est écrite, avec ce qui la montre et ce qui reste inconnu',
        'Rien d’autre n’a changé pour les visiteurs',
      ],
    };
  }
  const ask = loop.ask || 'find what explains it in the application and improve it';
  return {
    title: `${name}: ${conditionOf(loop, named, 'en')}`.slice(0, 120),
    request: `A figure of the application online set off a loop the person wrote.\nRead over the last ${days} days: “${name}” ${read}.\nWhat they ask in that case: ${ask}.\nFirst look in the code and the last specs for what may explain it. Say what the figure does not prove. Change as little as possible.`,
    criteria: [
      `The request is answered: ${ask}`,
      'The likely cause is written, with what shows it and what stays unknown',
      'Nothing else changed for visitors',
    ],
  };
}

/** Ready phrases, on whatever this project measures: the first figure of each source. */
export function templatesOf(
  measures: readonly (Named & { id: string; source: string })[],
): (Sentence & { phrase: Both })[] {
  const first = ['app', 'audience', 'pono'].flatMap(
    (source) => measures.find((m) => m.source === source) ?? [],
  );
  return first.flatMap((measure) => {
    const base = { measure: measure.id, days: 7 as const, ask: '' };
    const made: Sentence[] =
      measure.better === 'up'
        ? [
            { ...base, test: 'falls', value: 30, level: 'propose' },
            { ...base, test: 'below', value: 1, level: 'signal' },
          ]
        : [{ ...base, test: 'above', value: 0, level: 'signal' }];
    return made
      .filter((one) => valueFits(one.test, one.value, measure.unit))
      .map((one) => ({ ...one, phrase: phraseOf(one, measure) }));
  });
}

const words = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2);

/** The measure the person means, by its id or its name in either language; else the nearest ones. */
export function findMeasure<M extends { id: string; name: Both }>(
  measures: readonly M[],
  said: string,
): { found: M | null; near: M[] } {
  const asked = words(said);
  const id = said.trim().toLowerCase();
  const same = measures.find(
    (m) =>
      m.id === id ||
      m.id.endsWith(`:${id}`) ||
      [m.name.fr, m.name.en].some((n) => words(n).join(' ') === asked.join(' ') && asked.length),
  );
  if (same) return { found: same, near: [] };
  const score = (m: M) => {
    const own = new Set([...words(m.name.fr), ...words(m.name.en)]);
    return asked.filter((w) => own.has(w)).length;
  };
  const near = measures.filter((m) => score(m) > 0).sort((a, b) => score(b) - score(a));
  return { found: null, near };
}
