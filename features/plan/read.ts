import { parse, YAMLParseError } from 'yaml';
import {
  checkPlan,
  entries,
  PLAN_FILE_KEYS,
  PLAN_FILES,
  summarize,
  type ParsedYaml,
  type PlanCheck,
  type PlanFileKey,
  type PlanSummary,
} from './domain.ts';

/** Reads YAML text; a broken file says where it broke. */
export function readYaml(text: string): ParsedYaml {
  try {
    return { ok: true, value: parse(text) };
  } catch (error) {
    if (error instanceof YAMLParseError)
      return {
        ok: false,
        line: error.linePos?.[0]?.line ?? null,
        message: error.message.split('\n')[0]!.replace(/ at line \d+, column \d+:?$/, ''),
      };
    return { ok: false, line: null, message: 'unreadable' };
  }
}

/** A plan file's text checked: its problems and, when readable, where the project is. */
export function readPlan(text: string): PlanCheck & { summary: PlanSummary | null } {
  const check = checkPlan(readYaml(text));
  return { ...check, summary: check.plan ? summarize(check.plan) : null };
}

export interface PlanFiles {
  /** Where the files were read: `staging`, else `main`. */
  ref: string;
  texts: Record<PlanFileKey, string | null>;
  plan: (PlanCheck & { summary: PlanSummary | null }) | null;
  decisions: string[];
  learnings: string[];
}

/** The project's plan files, from texts read in its repository (null: the file is missing). */
export function planFiles(ref: string, read: Record<string, string | null>): PlanFiles {
  const texts = Object.fromEntries(
    PLAN_FILE_KEYS.map((key) => [key, read[PLAN_FILES[key]] ?? null]),
  ) as Record<PlanFileKey, string | null>;
  return {
    ref,
    texts,
    plan: texts.plan === null ? null : readPlan(texts.plan),
    decisions: texts.decisions ? entries(texts.decisions) : [],
    learnings: texts.learnings ? entries(texts.learnings) : [],
  };
}
