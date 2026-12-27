import { isMap, isSeq, parse, parseDocument, YAMLParseError } from 'yaml';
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

export interface NewPhase {
  title: string;
  exit?: string | undefined;
  specs: readonly string[];
}

/**
 * Adds to a written plan the phases it lacks, at its end (spec 061): what is there keeps its words,
 * its states and its comments. A phase of the same title is not added again. Null: the plan cannot
 * be read, and is never written over.
 */
export function addPhases(
  text: string,
  phases: readonly NewPhase[],
): { text: string; added: string[] } | null {
  const { plan } = checkPlan(readYaml(text));
  if (!plan) return null;
  const key = (title: string) => title.trim().toLowerCase();
  const titles = new Set(plan.phases.map((p) => key(p.title)));
  const ids = new Set(plan.phases.flatMap((p) => [p.id, ...p.specs.map((s) => s.id)]));
  const missing = phases.filter((p) => !titles.has(key(p.title)) && titles.add(key(p.title)));
  if (!missing.length) return { text, added: [] };
  const doc = parseDocument(text);
  if (!isMap(doc.contents)) return null;
  const written = doc.get('phases');
  const list = isSeq(written) ? written : doc.createNode([]);
  if (list !== written) doc.set('phases', list);
  list.flow = false;
  let n = plan.phases.length;
  for (const phase of missing) {
    do n += 1;
    while (ids.has(`p${n}`));
    let k = 0;
    const specs = phase.specs.map((name) => {
      do k += 1;
      while (ids.has(`p${n}.${k}`));
      return { id: `p${n}.${k}`, name, state: 'todo' };
    });
    list.add(
      doc.createNode({
        id: `p${n}`,
        title: phase.title,
        ...(phase.exit ? { exit: phase.exit } : {}),
        specs,
      }),
    );
  }
  return { text: doc.toString({ lineWidth: 0 }), added: missing.map((p) => p.title) };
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
