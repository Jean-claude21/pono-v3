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
  /** Read over 30 days instead of the goal's period. */
  long?: boolean;
  /** It made something worse, and the person has not said yet what to do of it. */
  asks?: boolean;
  /** Taken back: `moving` until it has left the code. */
  undone?: 'moving' | 'done' | null;
}

/** The period used when the first one had too few visits. */
export const LONG = 30;
export const periodOf = (goal: { days: number }, attempt: Pick<Attempt, 'long'>): number =>
  attempt.long ? Math.max(LONG, goal.days) : goal.days;

export type Step =
  | { kind: 'end'; outcome: Exclude<Outcome, 'stopped'> }
  | { kind: 'wait'; for: Wait; until: Date | null }
  /** A whole period passed since the last try came online: its effect is this day's figure. */
  | { kind: 'measure' }
  /** The period is over, with too few visits: it goes on to 30 days before anything is said. */
  | { kind: 'lengthen'; until: Date }
  | { kind: 'try' };

/** Whether enough came to conclude: over the period, only over 30 days, or not even then. */
export type Volume = 'enough' | 'long' | 'few';

export interface Least {
  measure: string;
  value: number;
}

/** What is not told is not « too few »: without a figure, nothing is held back. */
export function volumeOf(
  goal: { measure: string; days: number; least: Least | null },
  seen: number | null,
  seenLong: number | null,
): Volume {
  const { least } = goal;
  if (!least || least.measure === goal.measure || seen === null || seen >= least.value)
    return 'enough';
  return goal.days < LONG && seenLong !== null && seenLong >= least.value ? 'long' : 'few';
}

export type Verdict = 'better' | 'same' | 'worse' | 'small';
/** Under a tenth, a move is not told from chance. */
const CLEAR = 0.1;
/** Under this, a count says nothing: from two orders to one is « -50 % ». */
const ENOUGH = 10;

/** What a change gave, as far as two figures can say; never why. Null when one is missing. */
export function verdictOf(
  { unit, better }: Pick<Named, 'unit' | 'better'>,
  before: number | null,
  after: number | null,
  volume: Volume,
): Verdict | null {
  if (volume === 'few') return 'small';
  if (before === null || after === null) return null;
  if (unit === 'count' && Math.max(before, after) < ENOUGH) return 'small';
  if (before === after) return 'same';
  const change = before === 0 ? Infinity * Math.sign(after) : (after - before) / Math.abs(before);
  const gain = better === 'up' ? change : -change;
  return gain >= CLEAR ? 'better' : gain <= -CLEAR ? 'worse' : 'same';
}

/** A guard broken before the change accuses it of nothing, unless it got clearly worse since. */
export const accuses = (
  test: 'above' | 'below' | 'rises' | 'falls',
  known: number | undefined,
  now: number,
): boolean =>
  known === undefined ||
  (test === 'above' || test === 'rises'
    ? now > known && now - known >= known * CLEAR
    : now < known && known - now >= known * CLEAR);

/** Read by nobody any more: the person dropped it, or it went with what held it. */
export const dropped = (attempt: Pick<Attempt, 'state'>) =>
  attempt.state === null || attempt.state === 'abandoned';

/**
 * What a running goal does with the figure read. The person's choice on a change that made something
 * worse goes first, even when the target is there; then reached, then the day. One try at a time, and
 * the next one only once the effect of the last can be read.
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
  volume: Volume = 'enough',
  /** The figure the target is compared with, when it is not the period's. */
  aimed: number | null = figure,
): Step {
  const wait = (reason: Wait, until: Date | null = null): Step => ({
    kind: 'wait',
    for: reason,
    until,
  });
  const last = attempts.at(-1);
  if (last?.asks && now < endOf(goal.until)) return wait('choice');
  // Rising is true as soon as it is counted; « down to » needs the whole period.
  if (
    aimed !== null &&
    // A share of a handful of visits reaches anything.
    (goal.named.unit !== 'share' || volume !== 'few') &&
    (covered || goal.named.better === 'up') &&
    reached(goal.named, goal.target, aimed)
  )
    return { kind: 'end', outcome: 'reached' };
  if (now >= endOf(goal.until)) return { kind: 'end', outcome: 'date' };
  if (goal.level === 'signal') return wait('follow');
  if (last?.undone === 'moving') return wait('undo');
  if (last && !dropped(last) && !last.measured && !last.undone) {
    if (last.state !== 'on_staging') return wait('spec');
    if (!last.onlineAt) return wait('online');
    const readable = new Date(+last.onlineAt + periodOf(goal, last) * DAY);
    if (now < readable) return wait('effect', readable);
    if (!last.long && goal.days < LONG && volume !== 'enough')
      return { kind: 'lengthen', until: new Date(+last.onlineAt + LONG * DAY) };
    return figure === null ? wait('figure') : { kind: 'measure' };
  }
  if (attempts.length >= goal.tries) return { kind: 'end', outcome: 'tries' };
  if (figure === null) return wait('figure');
  if (!covered) return wait('early');
  // What nobody could measure is not tried.
  return volume === 'few' ? wait('few') : { kind: 'try' };
}

/** What was tried, for the next spec and for the chat. */
export interface Tried {
  number: number;
  title: string;
  before: number | null;
  after: number | null;
  dropped: boolean;
  undone?: boolean;
  verdict?: Verdict | null;
  /** The guard that got worse with it, in words. */
  guard?: Record<Lang, string> | null;
}

export function triedText(tried: Tried, named: Named, lang: Lang): string {
  const title = JSON.stringify(tried.title);
  const from = valueText(named, tried.before)[lang];
  const to = valueText(named, tried.after)[lang];
  if (tried.dropped)
    return lang === 'fr'
      ? `Essai ${String(tried.number)}, ${title}\u00a0: abandonné par la personne, aucun effet mesuré.`
      : `Try ${String(tried.number)}, ${title}: dropped by the person, no effect measured.`;
  const said =
    lang === 'fr'
      ? [
          `Essai ${String(tried.number)}, ${title}\u00a0: ${from} avant sa mise en ligne, ${to} une période après.`,
          tried.verdict === 'small' && 'Trop peu de visites ou de gestes pour conclure.',
          tried.guard && `Ce qui ne devait pas se dégrader l’a fait\u00a0: ${tried.guard.fr}.`,
          tried.undone && 'La personne l’a fait retirer\u00a0: ne le propose plus.',
        ]
      : [
          `Try ${String(tried.number)}, ${title}: ${from} before it came online, ${to} a period after.`,
          tried.verdict === 'small' && 'Too few visits or gestures to conclude.',
          tried.guard && `What had to stay as good got worse: ${tried.guard.en}.`,
          tried.undone && 'The person had it taken back: do not propose it again.',
        ];
  return said.filter(Boolean).join(' ');
}

/** The spec that takes a change out of the code, so that the next release does not bring it back. */
export function undoOf(
  tried: { title: string; number: string | null },
  lang: Lang,
): { title: string; request: string; criteria: string[] } {
  const what = `${tried.number ? `${tried.number} ` : ''}${JSON.stringify(tried.title)}`;
  if (lang === 'fr')
    return {
      title: `Retirer\u00a0: ${tried.title}`.slice(0, 120),
      request: [
        `La personne a choisi de revenir sur le changement de la spec ${what}.`,
        'Retire du code ce que cette spec a ajouté ou changé, et seulement cela\u00a0: retrouve ses commits avec git log. Garde ce que les autres specs ont fait depuis.',
        'N’efface aucune donnée et ne retire aucune migration déjà passée\u00a0: si la base a changé, laisse-la telle quelle et dis-le.',
      ].join('\n'),
      criteria: [
        'Un visiteur retrouve l’application comme avant ce changement',
        'Rien d’autre n’a changé, et aucune donnée n’est perdue',
      ],
    };
  return {
    title: `Take back: ${tried.title}`.slice(0, 120),
    request: [
      `The person chose to take back the change of the spec ${what}.`,
      'Take out of the code what that spec added or changed, and only that: find its commits with git log. Keep what the other specs did since.',
      'Erase no data and remove no migration already applied: if the database changed, leave it as it is and say so.',
    ].join('\n'),
    criteria: [
      'A visitor finds the application as it was before this change',
      'Nothing else changed, and no data is lost',
    ],
  };
}

/** What the next spec is asked: the target, today's figure, the person's words and the tries before. */
export function tryOf(
  goal: {
    target: number;
    days: number;
    tries: number;
    ask: string;
    lang: Lang;
    guards?: readonly { says: Record<Lang, string> }[];
  },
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
  const guards = (goal.guards ?? []).map((one) => one.says[lang]);
  const past = tried.map((one) => `- ${triedText(one, named, lang)}`);
  if (lang === 'fr')
    return {
      title: `${name}\u00a0: vers ${to} (essai ${number})`.slice(0, 120),
      request: [
        `La personne vise un chiffre de l’application en ligne\u00a0: «\u00a0${name}\u00a0», ${named.better === 'up' ? 'atteindre' : 'descendre à'} ${to} sur ${days} jours.`,
        `Lu aujourd’hui sur ${days} jours\u00a0: ${read}.`,
        ...(goal.ask ? [`Ce qu’elle souhaite ou interdit\u00a0: ${goal.ask}`] : []),
        ...(guards.length ? [`À ne pas dégrader\u00a0: ${guards.join('\u00a0; ')}.`] : []),
        ...(past.length ? ['Déjà essayé\u00a0:', ...past] : []),
        'Choisis une seule amélioration, la plus probable d’après le code et ces essais, et dis pourquoi celle-là. Un chiffre qui a bougé après un essai ne prouve pas que l’essai en est la cause. Ne refais pas un essai resté sans effet. N’invente ni avis, ni chiffre, ni promesse, et ne touche pas à la façon dont ce chiffre est compté.',
      ].join('\n'),
      criteria: [
        ...(goal.ask
          ? [`Ce que la personne souhaite ou interdit est respecté\u00a0: ${goal.ask}`]
          : []),
        'Une seule amélioration, visible par un visiteur, et la raison de ce choix est écrite dans les documents du projet',
        `La façon de compter «\u00a0${name}\u00a0» n’a pas changé\u00a0: aucun fichier qui le compte n’est modifié`,
        'Le reste de l’application marche comme avant',
      ],
    };
  return {
    title: `${name}: towards ${to} (try ${number})`.slice(0, 120),
    request: [
      `The person aims at a figure of the application online: “${name}”, ${named.better === 'up' ? 'reach' : 'come down to'} ${to} over ${days} days.`,
      `Read today over ${days} days: ${read}.`,
      ...(goal.ask ? [`What they wish or forbid: ${goal.ask}`] : []),
      ...(guards.length ? [`Not to make worse: ${guards.join('; ')}.`] : []),
      ...(past.length ? ['Already tried:', ...past] : []),
      'Choose one single improvement, the likeliest from the code and these tries, and say why that one. A figure that moved after a try does not prove that the try caused it. Do not repeat a try that had no effect. Invent no review, figure or promise, and do not touch how this figure is counted.',
    ].join('\n'),
    criteria: [
      ...(goal.ask ? [`What the person wishes or forbids is respected: ${goal.ask}`] : []),
      'One single improvement, visible to a visitor, and the reason for this choice is written in the project’s documents',
      `The way “${name}” is counted has not changed: no file that counts it is modified`,
      'The rest of the application works as before',
    ],
  };
}

/** The spec that makes the application count what a goal needs (spec 076). */
export function countOf(
  missing: readonly { name: Record<Lang, string>; how: Record<Lang, string> }[],
  lang: Lang,
): { title: string; request: string; criteria: string[] } {
  const names = missing.map((one) => one.name[lang]);
  const list = missing.map((one) => `- ${one.name[lang]}\u00a0: ${one.how[lang]}`);
  if (lang === 'fr')
    return {
      title: `Compter\u00a0: ${names.join(', ')}`.slice(0, 120),
      request: [
        'L’application doit dire elle-même les chiffres que le but du projet suit, et ne les compte pas encore\u00a0:',
        ...list,
        'Pars des fonctionnalités prêtes de ~/.pono/features (« figures », et celles nommées ci-dessus) et suis leur README. Garde les clés des chiffres telles que le README et la fiche d’objectif les écrivent.',
        'Mets à jour la page de confidentialité si elle existe\u00a0: elle dit ce qui est compté et gardé, et rien qui soit devenu faux. Teste chaque chiffre sur une vraie base. Ne change rien d’autre.',
      ].join('\n'),
      criteria: [
        ...names.map(
          (name) => `L’application dit «\u00a0${name}\u00a0» à Pono, et le total est juste`,
        ),
        'Seuls des totaux sont dits\u00a0: ni nom, ni e-mail, ni ligne',
        'La page de confidentialité dit vrai sur ce qui est compté et gardé',
      ],
    };
  return {
    title: `Count: ${names.join(', ')}`.slice(0, 120),
    request: [
      'The application must tell the figures the goal of the project follows, and does not count them yet:',
      ...list.map((line) => line.replace('\u00a0:', ':')),
      'Start from the ready features in ~/.pono/features (« figures », and those named above) and follow their README. Keep the keys of the figures as the README and the objective sheet write them.',
      'Update the privacy page if there is one: it says what is counted and kept, and nothing that became false. Test each figure on a real database. Change nothing else.',
    ].join('\n'),
    criteria: [
      ...names.map((name) => `The application tells Pono “${name}”, and the total is right`),
      'Only totals are told: no name, no e-mail, no row',
      'The privacy page tells the truth about what is counted and kept',
    ],
  };
}
