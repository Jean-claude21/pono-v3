import type { Measure } from '@pono/contracts';
import type { Database } from '@pono/platform';
import type { Figures, Period, Values } from './domain.ts';

export interface Person {
  id: string;
  login: string;
}

/** The audience tool a project chose; `source` changes with the account or the site. */
export interface Audience {
  name: string;
  page: string | null;
  source: string;
  chosenAt: Date;
  measures: readonly Measure[];
  read(now: Period, before: Period): Promise<Figures>;
}

/** The live application, asked for its own figures. */
export interface OwnFigures {
  /** What a site recognises Pono by, the same each time; never kept. */
  pass(context: string): string;
  /** `https` only, never a private address nor a redirect. */
  fetch(address: string, init: RequestInit): Promise<Response>;
}

/** Figures Pono already has: a feature declares its measures and gives their values. */
export interface MeasureSource {
  measures: readonly Measure[];
  read(
    projectId: string,
    periods: { now: Period; before: Period },
    /** The files of the shared branch; null when they cannot be read. */
    paths: readonly string[] | null,
  ): Promise<{ now: Values; before: Values }>;
}

export interface MeasuresDeps {
  db: Database;
  audience(projectId: string): Promise<Audience | null>;
  own: OwnFigures;
  sources: readonly MeasureSource[];
  /** What everyone sees: since when, the first time; null when nothing is online. */
  live(projectId: string): Promise<{ since: Date; first: Date; host: string | null } | null>;
  paths(projectId: string): Promise<string[] | null>;
  /** The code of a failure at a tool. */
  problemOf(error: unknown): string;
  /** A spec the person asks for: it starts at once. */
  ask(
    person: Person,
    slug: string,
    input: { title: string; request: string; criteria: string[] },
    source: 'console' | 'assistant',
  ): Promise<{ id: string }>;
  onMoved?: (projectId: string) => void;
  onFailure?: (code: string, error: unknown) => void;
  now?: () => Date;
}
