import { MEASURE_PERIODS, type Measure } from '@pono/contracts';

const DAY = 86_400_000;
/** A reading is kept this long. */
export const FRESH_MS = 3_600_000;
/** The file by which an application tells its visits (the ready feature « audience »). */
export const TELLER = 'src/platform/visits.ts';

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
  source: 'audience' | 'pono',
  figures: Pick<Figures, 'now' | 'before'> | null,
) =>
  measures.map(({ key, name, unit, better }) => ({
    key,
    source,
    name,
    unit,
    better,
    now: figures?.now[key] ?? null,
    before: figures?.before[key] ?? null,
  }));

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
