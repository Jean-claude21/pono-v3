import {
  amountOf,
  reached,
  readingOf,
  valueText,
  type GOAL_WAITS,
  type LoopNamed,
} from '@pono/contracts';

export type Named = LoopNamed;
export type Outcome = 'reached' | 'tries' | 'date' | 'stopped';
export type Wait = (typeof GOAL_WAITS)[number];
type Lang = 'fr' | 'en';

export const DAY = 86_400_000;
/** A goal holds a year at most: past that, it is another plan. */
export const MAX_DAYS = 366;

/** The first moment after the last day of a goal. */
export const endOf = (until: string): Date => new Date(Date.parse(`${until}T00:00:00Z`) + DAY);

/** Whether this day may end a goal written now: a later day, within a year. */
export function dayFits(until: string, now: Date): boolean {
  const left = +endOf(until) - +now;
  return left > DAY && left <= MAX_DAYS * DAY;
}

/** One try: a spec, and what the figure was before it came online and a whole period after. */
export interface Attempt {
  state: string | null;
  onlineAt: Date | null;
  /** Its effect was read. */
  measured: boolean;
}

export type Step =
  | { kind: 'end'; outcome: Exclude<Outcome, 'stopped'> }
  | { kind: 'wait'; for: Wait; until: Date | null }
  /** A whole period passed since the last try came online: its effect is this day's figure. */
  | { kind: 'measure' }
  | { kind: 'try' };

/** Read by nobody any more: the person dropped it, or it went with what held it. */
export const dropped = (attempt: Pick<Attempt, 'state'>) =>
  attempt.state === null || attempt.state === 'abandoned';

/**
 * What a running goal does with the figure read: reached goes first, then the day; one try at a time,
 * and the next one only once the effect of the last can be read.
 */
export function stepOf(
  goal: {
    named: Pick<Named, 'unit' | 'better'>;
    target: number;
    days: number;
    tries: number;
    until: string;
    level: 'signal' | 'propose' | 'build';
  },
  figure: number | null,
  covered: boolean,
  attempts: readonly Attempt[],
  now: Date,
): Step {
  // Rising is true as soon as it is counted; « down to » needs the whole period.
  if (
    figure !== null &&
    (covered || goal.named.better === 'up') &&
    reached(goal.named, goal.target, figure)
  )
    return { kind: 'end', outcome: 'reached' };
  if (now >= endOf(goal.until)) return { kind: 'end', outcome: 'date' };
  const wait = (reason: Wait, until: Date | null = null): Step => ({
    kind: 'wait',
    for: reason,
    until,
  });
  if (goal.level === 'signal') return wait('follow');
  const last = attempts.at(-1);
  if (last && !dropped(last) && !last.measured) {
    if (last.state !== 'on_staging') return wait('spec');
    if (!last.onlineAt) return wait('online');
    const readable = new Date(+last.onlineAt + goal.days * DAY);
    if (now < readable) return wait('effect', readable);
    return figure === null ? wait('figure') : { kind: 'measure' };
  }
  if (attempts.length >= goal.tries) return { kind: 'end', outcome: 'tries' };
  if (figure === null) return wait('figure');
  return covered ? { kind: 'try' } : wait('early');
}

/** What was tried, for the next spec and for the chat. */
export interface Tried {
  number: number;
  title: string;
  before: number | null;
  after: number | null;
  dropped: boolean;
}

export function triedText(tried: Tried, named: Named, lang: Lang): string {
  const title = JSON.stringify(tried.title);
  const from = valueText(named, tried.before)[lang];
  const to = valueText(named, tried.after)[lang];
  if (tried.dropped)
    return lang === 'fr'
      ? `Essai ${String(tried.number)}, ${title}\u00a0: abandonné par la personne, aucun effet mesuré.`
      : `Try ${String(tried.number)}, ${title}: dropped by the person, no effect measured.`;
  return lang === 'fr'
    ? `Essai ${String(tried.number)}, ${title}\u00a0: ${from} avant sa mise en ligne, ${to} une période après.`
    : `Try ${String(tried.number)}, ${title}: ${from} before it came online, ${to} a period after.`;
}

/** What the next spec is asked: the target, today's figure, the person's words and the tries before. */
export function tryOf(
  goal: { target: number; days: number; tries: number; ask: string; lang: Lang },
  named: Named,
  figures: { now: number | null; before: number | null },
  tried: readonly Tried[],
): { title: string; request: string; criteria: string[] } {
  const { lang } = goal;
  const name = named.name[lang];
  const to = amountOf(goal.target, named, lang);
  const read = readingOf(named, figures.now, figures.before)[lang];
  const number = `${String(tried.length + 1)}/${String(goal.tries)}`;
  const days = String(goal.days);
  const past = tried.map((one) => `- ${triedText(one, named, lang)}`);
  if (lang === 'fr')
    return {
      title: `${name}\u00a0: vers ${to} (essai ${number})`.slice(0, 120),
      request: [
        `La personne vise un chiffre de l’application en ligne\u00a0: «\u00a0${name}\u00a0», ${named.better === 'up' ? 'atteindre' : 'descendre à'} ${to} sur ${days} jours.`,
        `Lu aujourd’hui sur ${days} jours\u00a0: ${read}.`,
        ...(goal.ask ? [`Ce qu’elle souhaite ou interdit\u00a0: ${goal.ask}`] : []),
        ...(past.length ? ['Déjà essayé\u00a0:', ...past] : []),
        'Choisis une seule amélioration, la plus probable d’après le code et ces essais, et dis pourquoi celle-là. Un chiffre qui a bougé après un essai ne prouve pas que l’essai en est la cause. Ne refais pas un essai resté sans effet. N’invente ni avis, ni chiffre, ni promesse, et ne touche pas à la façon dont ce chiffre est compté.',
      ].join('\n'),
      criteria: [
        ...(goal.ask
          ? [`Ce que la personne souhaite ou interdit est respecté\u00a0: ${goal.ask}`]
          : []),
        'Une seule amélioration, visible par un visiteur, et la raison de ce choix est écrite',
        `La façon de compter «\u00a0${name}\u00a0» n’a pas changé`,
        'Le reste de l’application marche comme avant',
      ],
    };
  return {
    title: `${name}: towards ${to} (try ${number})`.slice(0, 120),
    request: [
      `The person aims at a figure of the application online: “${name}”, ${named.better === 'up' ? 'reach' : 'come down to'} ${to} over ${days} days.`,
      `Read today over ${days} days: ${read}.`,
      ...(goal.ask ? [`What they wish or forbid: ${goal.ask}`] : []),
      ...(past.length ? ['Already tried:', ...past] : []),
      'Choose one single improvement, the likeliest from the code and these tries, and say why that one. A figure that moved after a try does not prove that the try caused it. Do not repeat a try that had no effect. Invent no review, figure or promise, and do not touch how this figure is counted.',
    ].join('\n'),
    criteria: [
      ...(goal.ask ? [`What the person wishes or forbids is respected: ${goal.ask}`] : []),
      'One single improvement, visible to a visitor, and the reason for this choice is written',
      `The way “${name}” is counted has not changed`,
      'The rest of the application works as before',
    ],
  };
}
