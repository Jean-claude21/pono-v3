import { z } from 'zod';
import { MEASURE_PERIODS, Measure } from '@pono/contracts';

const DAY = 86_400_000;
/** A reading is kept this long. */
export const FRESH_MS = 3_600_000;
/** The file by which an application tells its visits (the ready feature « audience »). */
export const TELLER = 'src/platform/visits.ts';

/** The file by which an application tells its own figures (the ready feature « figures »). */
export const FIGURES_TELLER = 'src/platform/figures.ts';

export interface Period {
  from: Date;
  to: Date;
}
export type Values = Record<string, number | null>;
export interface Figures {
  now: Values;
  before: Values;
  tops: {
    key: string;
    name: { fr: string; en: string };
    rows: { name: string; value: number }[];
  }[];
  /** What the application declared with them; a tool's measures are known already. */
  measures?: Measure[];
}

/** The days asked, or the shortest period. */
export const daysOf = (raw: unknown): number =>
  MEASURE_PERIODS.find((days) => days === Number(raw)) ?? MEASURE_PERIODS[0];

/** The last days, and as many before. */
export function periods(at: Date, days: number): { now: Period; before: Period } {
  const start = new Date(+at - days * DAY);
  return {
    now: { from: start, to: at },
    before: { from: new Date(+start - days * DAY), to: start },
  };
}

/** Nothing was received over any period, nor over the one before. */
export const isEmpty = (figures: Record<string, Figures> | null): boolean =>
  Object.values(figures ?? {}).every(({ now, before }) =>
    [...Object.values(now), ...Object.values(before)].every((value) => !value),
  );

/** The measures with their values; one the source said nothing of has no figure, never a zero. */
export const valued = (
  measures: readonly Measure[],
  source: 'audience' | 'app' | 'pono',
  figures: Pick<Figures, 'now' | 'before'> | null,
) =>
  measures.map(({ key, name, unit, currency, better }) => ({
    key,
    source,
    name,
    unit,
    ...(currency ? { currency } : {}),
    better,
    now: figures?.now[key] ?? null,
    before: figures?.before[key] ?? null,
  }));

const Said = z.string().trim().min(1).max(60);
/** What an application may say: totals and their names, nothing else. */
const AppFigures = z.strictObject({
  figures: z
    .array(
      z
        .strictObject({
          ...Measure.shape,
          key: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/),
          name: z.strictObject({ fr: Said, en: Said }),
          currency: z
            .string()
            .regex(/^[A-Z]{3}$/)
            .optional(),
          now: z.number().nullable(),
          before: z.number().nullable(),
        })
        .refine((f) => (f.unit === 'money') === Boolean(f.currency))
        .refine(
          (f) => f.unit !== 'share' || [f.now, f.before].every((v) => !v || (v > 0 && v <= 1)),
        ),
    )
    .max(20)
    .refine((all) => new Set(all.map((f) => f.key)).size === all.length),
});

/** The figures of an application's answer; null when it is not one Pono accepts. */
export function appFigures(raw: unknown): Figures | null {
  const read = AppFigures.safeParse(raw);
  if (!read.success) return null;
  const { figures } = read.data;
  return {
    measures: figures.map(({ key, name, unit, currency, better }) => ({
      key,
      name,
      unit,
      ...(currency ? { currency } : {}),
      better,
    })),
    now: Object.fromEntries(figures.map((f) => [f.key, f.now])),
    before: Object.fromEntries(figures.map((f) => [f.key, f.before])),
    tops: [],
  };
}

export const MAX_WHAT = 200;
/** What the person wants counted, on one line; null when there is nothing to start from. */
export function whatOf(raw: unknown): string | null {
  const what = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
  return what.length >= 3 && what.length <= MAX_WHAT ? what : null;
}

const shortened = (text: string) => (text.length > 60 ? `${text.slice(0, 59).trimEnd()}…` : text);

/** The spec that makes the application tell one more figure. */
export const figureRequest = (lang: 'fr' | 'en', what: string) =>
  lang === 'fr'
    ? {
        title: `Compter : ${shortened(what)}`,
        request: `Faire dire à l’application un chiffre de plus : « ${what} ».\nPars de la fonctionnalité prête « figures » (~/.pono/features/figures) et suis son README. Les fonctionnalités « accounts » et « payments » apportent déjà leurs chiffres : sers-t’en s’ils répondent à la demande. Ne change rien d’autre.`,
        criteria: [
          `Le chiffre répond à la demande : ${what}`,
          'Il est juste sur une vraie base, dans la période et dans celle d’avant, et testé',
          'Seul un total est dit : ni nom, ni e-mail, ni ligne',
          'Sans PONO_FIGURES_TOKEN, l’adresse ne dit rien et ne lit rien',
          `Le dépôt contient : ${FIGURES_TELLER}`,
        ],
      }
    : {
        title: `Count: ${shortened(what)}`,
        request: `Make the application tell one more figure: “${what}”.\nStart from the ready feature « figures » (~/.pono/features/figures) and follow its README. The features « accounts » and « payments » already bring theirs: use them when they answer the request. Change nothing else.`,
        criteria: [
          `The figure answers the request: ${what}`,
          'It is right on a real database, over the period and the one before, and tested',
          'Only a total is told: no name, no e-mail, no row',
          'Without PONO_FIGURES_TOKEN the address says nothing and reads nothing',
          `The repository holds: ${FIGURES_TELLER}`,
        ],
      };

export const setupRequest = (lang: 'fr' | 'en', tool: string) =>
  lang === 'fr'
    ? {
        title: 'Compter les visites',
        request: `Ajouter à l’application le compte de ses visites, envoyé à ${tool}.\nPars de la fonctionnalité prête « audience » (~/.pono/features/audience) et suis son README. Ne change rien d’autre.`,
        criteria: [
          'Chaque page vue est envoyée une fois, sans cookie et sans les paramètres de l’adresse',
          'Sans VISITS_TO, rien n’est envoyé et l’application marche pareil',
          'La page de confidentialité, si elle existe, dit ce que cette mesure envoie et à qui',
          `Le dépôt contient : ${TELLER}`,
        ],
      }
    : {
        title: 'Count the visits',
        request: `Make the application count its visits, told to ${tool}.\nStart from the ready feature « audience » (~/.pono/features/audience) and follow its README. Change nothing else.`,
        criteria: [
          'Each page seen is sent once, without a cookie and without the parameters of the address',
          'Without VISITS_TO nothing is sent and the application works the same',
          'The privacy page, if there is one, says what this measure sends and to whom',
          `The repository holds: ${TELLER}`,
        ],
      };
