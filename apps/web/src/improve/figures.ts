import type { Measure } from '@pono/contracts';

const number = (lang: string, options: Intl.NumberFormatOptions) =>
  new Intl.NumberFormat(lang, options);

/** Whole amounts without their zeros: 5 000 F CFA, 12,50 €. */
const money = (value: number, currency = 'EUR'): Intl.NumberFormatOptions => ({
  style: 'currency',
  currency,
  ...(Number.isInteger(value) ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {}),
});

/** A figure in the person's language; null when there is none, for the caller to say so. */
export function figure(
  value: number | null,
  { unit, currency }: Pick<Measure, 'unit' | 'currency'>,
  lang: string,
): string | null {
  if (value === null) return null;
  // The amount stays whole, the currency may go under it on a narrow screen.
  if (unit === 'money')
    return number(lang, money(value, currency))
      .formatToParts(value)
      .map((part) => (part.type === 'literal' ? ' ' : part.value))
      .join('');
  if (unit === 'share')
    return number(lang, { style: 'percent', maximumFractionDigits: 0 }).format(value);
  if (unit === 'count') return number(lang, { maximumFractionDigits: 0 }).format(value);
  const seconds = Math.round(value);
  const part = (n: number, of: 'minute' | 'second') =>
    number(lang, { style: 'unit', unit: of, unitDisplay: 'short' }).format(n);
  return seconds < 60
    ? part(seconds, 'second')
    : `${part(Math.floor(seconds / 60), 'minute')} ${part(seconds % 60, 'second')}`;
}

/** Under this, a percentage says more than the figures do. */
const ENOUGH = 10;

/**
 * What changed since the period before: a percentage, or the plain difference when the figures are small
 * or are shares already. `way` says whether it is good news.
 */
export function changeOf(
  {
    now,
    before,
    unit,
    currency,
    better,
  }: Pick<Measure, 'unit' | 'currency' | 'better'> & { now: number | null; before: number | null },
  lang: string,
): { text: string | null; way: 'good' | 'bad' | 'same' } {
  if (now === null || before === null) return { text: null, way: 'same' };
  const sign: Intl.NumberFormatOptions = { signDisplay: 'exceptZero', maximumFractionDigits: 0 };
  let shown: number;
  let text: string;
  if (unit === 'share') {
    shown = Math.round(now * 100) - Math.round(before * 100);
    text = `${number(lang, sign).format(shown)} pts`;
  } else if (before >= ENOUGH) {
    shown = Math.round(((now - before) / before) * 100);
    text = number(lang, { ...sign, style: 'percent' }).format(shown / 100);
  } else if (unit === 'money') {
    shown = Math.round((now - before) * 100) / 100;
    text = number(lang, { ...money(shown, currency), signDisplay: 'exceptZero' }).format(shown);
  } else {
    shown = Math.round(now) - Math.round(before);
    text =
      unit === 'seconds'
        ? number(lang, { ...sign, style: 'unit', unit: 'second', unitDisplay: 'short' }).format(
            shown,
          )
        : number(lang, sign).format(shown);
  }
  if (!shown) return { text: '=', way: 'same' };
  return { text, way: shown > 0 === (better === 'up') ? 'good' : 'bad' };
}

export const partOf = (value: number, most: number) =>
  most > 0 ? `${Math.max(1, Math.round((value / most) * 100))}%` : '0%';
