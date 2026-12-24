import { amountOf, readingOf, type LoopNamed } from './loops.ts';
import type { GoalSentence } from './index.ts';

/** The words of a goal (spec 043): the console, the chat and the e-mail read the same sentence. */
type Lang = 'fr' | 'en';
type Both = Record<Lang, string>;

/** Whether a figure is where the goal wants it. A share is written in percent. */
export function reached(
  { unit, better }: Pick<LoopNamed, 'unit' | 'better'>,
  target: number,
  now: number,
): boolean {
  // 0.29 × 100 is 28.999…: rounded where the person cannot see the difference.
  const shown = unit === 'share' ? Math.round(now * 1000) / 10 : now;
  return better === 'up' ? shown >= target : shown <= target;
}

/** A target that means something: more than nothing to reach, a share in percent. */
export const targetFits = ({ unit, better }: LoopNamed, target: number): boolean =>
  (unit !== 'share' || target <= 100) && (better === 'up' ? target > 0 : target >= 0);

const dayOf = (day: string, lang: Lang) =>
  new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' }).format(
    new Date(`${day}T00:00:00Z`),
  );

/** The figure alone, in its unit. */
export function valueText(named: LoopNamed, value: number | null): Both {
  const both = readingOf(named, value, null);
  return { fr: both.fr.split(' (')[0]!, en: both.en.split(' (')[0]! };
}

export function goalPhrase(goal: Omit<GoalSentence, 'measure'>, named: LoopNamed): Both {
  const { target, days, tries, until, level, ask } = goal;
  const say = (lang: Lang) => {
    const to = amountOf(target, named, lang);
    const words =
      lang === 'fr'
        ? {
            aim: `«\u00a0${named.name.fr}\u00a0»\u00a0: ${named.better === 'up' ? 'atteindre' : 'descendre à'} ${to} sur ${String(days)} jours, jusqu’au ${dayOf(until, lang)} au plus tard`,
            most: tries === 1 ? 'en 1 essai' : `en ${String(tries)} essais au plus`,
            signal: 'me dire où j’en suis, sans rien changer',
            propose: 'me proposer une spec à la fois',
            build: 'construire une spec à la fois dans mes plages de travail autonome',
            colon: '\u00a0: ',
          }
        : {
            aim: `“${named.name.en}”: ${named.better === 'up' ? 'reach' : 'come down to'} ${to} over ${String(days)} days, by ${dayOf(until, lang)}`,
            most: tries === 1 ? 'in 1 try' : `in at most ${String(tries)} tries`,
            signal: 'tell me where I stand, change nothing',
            propose: 'propose one spec at a time',
            build: 'build one spec at a time in my autonomous work windows',
            colon: ': ',
          };
    if (level === 'signal') return `${words.aim}, ${words.signal}`;
    return `${words.aim}, ${words.most}, ${words[level]}${ask ? `${words.colon}${ask}` : ''}`;
  };
  return { fr: say('fr'), en: say('en') };
}
