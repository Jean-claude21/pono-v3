import type { LoopSentence as Sentence, Measure } from './index.ts';

/** The words of a loop (spec 042): the console, the chat and the e-mail read the same sentence. */
type Lang = 'fr' | 'en';
type Both = Record<Lang, string>;
export type LoopNamed = Pick<Measure, 'name' | 'unit' | 'currency' | 'better'>;
type Named = LoopNamed;

/** These compare with the period before, in percent. */
export const compares = (test: Sentence['test']) => test === 'falls' || test === 'rises';

/** Whether a value makes sense: a fall is of 100 % at most, a share too. */
export const valueFits = (test: Sentence['test'], value: number, unit: Measure['unit']): boolean =>
  compares(test)
    ? value >= 1 && value <= (test === 'falls' ? 99 : 1000)
    : unit === 'share'
      ? value <= 100
      : value > 0 || test === 'above';

function amount(value: number, { unit, currency }: Named, lang: Lang): string {
  const format = (options: Intl.NumberFormatOptions) =>
    new Intl.NumberFormat(lang, options).format(value);
  if (unit === 'money')
    return format({
      style: 'currency',
      currency: currency ?? 'EUR',
      ...(Number.isInteger(value) ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {}),
    });
  if (unit === 'seconds') return `${format({ maximumFractionDigits: 0 })} s`;
  return format({ maximumFractionDigits: 1 });
}
const percent = (value: number, lang: Lang, signed = false) =>
  new Intl.NumberFormat(lang, {
    style: 'percent',
    maximumFractionDigits: 1,
    ...(signed ? { signDisplay: 'exceptZero', maximumFractionDigits: 0 } : {}),
  }).format(value / 100);

const TEST: Record<Lang, Record<Sentence['test'], (value: string) => string>> = {
  fr: {
    below: (v) => `passe sous ${v}`,
    above: (v) => `passe au-dessus de ${v}`,
    falls: (v) => `baisse de plus de ${v}`,
    rises: (v) => `monte de plus de ${v}`,
  },
  en: {
    below: (v) => `goes below ${v}`,
    above: (v) => `goes above ${v}`,
    falls: (v) => `falls by more than ${v}`,
    rises: (v) => `rises by more than ${v}`,
  },
};
const LEVEL: Record<Lang, Record<Sentence['level'], string>> = {
  fr: {
    signal: 'me le dire',
    propose: 'me proposer une spec',
    build: 'construire une spec dans mes plages de travail autonome',
  },
  en: {
    signal: 'tell me',
    propose: 'propose a spec',
    build: 'build a spec in my autonomous work windows',
  },
};

/** A value a person wrote, in the unit of the measure: a share is in percent. */
export const amountOf = (value: number, named: Named, lang: Lang) =>
  named.unit === 'share' ? percent(value, lang) : amount(value, named, lang);

/** « falls by more than 20% », in the unit of the measure. */
export const conditionOf = (
  { test, value }: Pick<Sentence, 'test' | 'value'>,
  named: Named,
  lang: Lang,
) =>
  TEST[lang][test](
    compares(test) || named.unit === 'share' ? percent(value, lang) : amount(value, named, lang),
  );

/** The loop read again as the person would say it: the same sentence everywhere. */
export function phraseOf(loop: Omit<Sentence, 'measure'>, named: Named): Both {
  const say = (lang: Lang) => {
    const test = conditionOf(loop, named, lang);
    const then = `${LEVEL[lang][loop.level]}${loop.ask ? `${lang === 'fr' ? '\u00a0' : ''}: ${loop.ask}` : ''}`;
    return lang === 'fr'
      ? `Quand «\u00a0${named.name.fr}\u00a0» ${test} sur ${String(loop.days)} jours, ${then}`
      : `When “${named.name.en}” ${test} over ${String(loop.days)} days, ${then}`;
  };
  return { fr: say('fr'), en: say('en') };
}

/** The figures of a reading, in one line. */
export function readingOf(named: Named, now: number | null, before: number | null): Both {
  const say = (lang: Lang) => {
    const one = (value: number | null) =>
      value === null
        ? { fr: 'inconnu', en: 'unknown' }[lang]
        : named.unit === 'share'
          ? percent(value * 100, lang)
          : amount(value, named, lang);
    const change =
      now !== null && before ? `, ${percent(((now - before) / before) * 100, lang, true)}` : '';
    return lang === 'fr'
      ? `${one(now)} (${one(before)} avant${change})`
      : `${one(now)} (${one(before)} before${change})`;
  };
  return { fr: say('fr'), en: say('en') };
}
