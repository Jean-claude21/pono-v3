import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LineCounter, parseDocument } from 'yaml';
import { GENERAL, ObjectiveSheet } from '@pono/contracts';

/** A sheet read and checked; each problem says its line, so that whoever wrote it finds it. */
export function readSheet(text: string): { sheet: ObjectiveSheet | null; problems: string[] } {
  const lines = new LineCounter();
  const doc = parseDocument(text, { lineCounter: lines });
  if (doc.errors.length)
    return {
      sheet: null,
      problems: doc.errors.map((e) => `line ${String(lines.linePos(e.pos[0]).line)}: ${e.message}`),
    };
  const read = ObjectiveSheet.safeParse(doc.toJS());
  if (read.success) return { sheet: read.data, problems: [] };
  return {
    sheet: null,
    problems: read.error.issues.map((issue) => {
      // The nearest thing written: a missing field has no line of its own.
      let node: unknown;
      for (let n = issue.path.length; n >= 0 && !node; n -= 1)
        node = n ? doc.getIn(issue.path.slice(0, n) as (string | number)[], true) : doc.contents;
      const at = (node as { range?: [number, number, number] | null } | undefined)?.range?.[0] ?? 0;
      return `line ${String(lines.linePos(at).line)}, ${issue.path.join('.') || 'the sheet'}: ${issue.message}`;
    }),
  };
}

/** The sheets of a folder, in the order of their names. */
export function sheetsIn(dir: string): ObjectiveSheet[] {
  const sheets = readdirSync(dir)
    .filter((name) => name.endsWith('.yaml'))
    .sort()
    .map((name) => {
      const { sheet, problems } = readSheet(readFileSync(join(dir, name), 'utf8'));
      if (!sheet) throw new Error(`objective sheet ${name}: ${problems.join(' ')}`);
      return sheet;
    });
  const ids = sheets.map((s) => s.id);
  if (new Set(ids).size !== ids.length) throw new Error('two objective sheets share an id');
  if (!ids.includes(GENERAL)) throw new Error(`the sheet « ${GENERAL} » is missing`);
  return sheets;
}

let base: ObjectiveSheet[] | null = null;
export const objectiveSheets = (): ObjectiveSheet[] =>
  (base ??= sheetsIn(join(import.meta.dirname, 'base')));
