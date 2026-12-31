import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import type { MethodFile } from '@pono/contracts';
import { readYaml } from '@pono/plan';
import { checkMethod, type MethodCheck } from './domain.ts';

/** A method Pono can use: its checked data, its text as written, and whose it is. */
export interface KnownMethod {
  method: MethodFile;
  text: string;
  /** True for the person's own methods; false for Pono's base methods. */
  mine: boolean;
}

/** Reads and checks a method's YAML text. */
export function readMethod(text: string): MethodCheck {
  return checkMethod(readYaml(text));
}

const BASE_DIR = join(import.meta.dirname, 'base');
let base: KnownMethod[] | null = null;

/** Pono's base methods: the files of `base/`, in the order of their names. */
export function baseMethods(): KnownMethod[] {
  if (base) return base;
  base = readdirSync(BASE_DIR)
    .filter((name) => name.endsWith('.yaml'))
    .sort()
    .map((name) => {
      const text = readFileSync(join(BASE_DIR, name), 'utf8');
      const { method, problems } = readMethod(text);
      if (!method || problems.length) throw new Error(`base method ${name}: ${problems.join(' ')}`);
      return { method, text, mine: false };
    });
  return base;
}

/** The YAML of a method given as data (from the chat), with the line that says whose it is. */
export function methodText(value: unknown): string {
  return `# A method written with Pono (spec 015).\n${stringify(value, { lineWidth: 0 })}`;
}

/**
 * The method that applies to a project, from the text of its `.pono/method.yaml` (spec 018): a
 * section the file lacks comes from the base method of the same id, then from the base method
 * « other ». Pono never invents a rule: every section comes from a method file.
 */
export function effectiveMethod(text: string | null | undefined): {
  spec: MethodFile['spec'];
  quality: NonNullable<MethodFile['quality']>;
  review: NonNullable<MethodFile['review']>;
} {
  const own = text ? readMethod(text).method : null;
  const bases = baseMethods();
  const same = own ? bases.find((b) => b.method.id === own.id)?.method : undefined;
  const other = bases.find((b) => b.method.id === 'other')!.method;
  return {
    spec: own?.spec ?? same?.spec ?? other.spec,
    quality: own?.quality ?? same?.quality ?? other.quality!,
    review: own?.review ?? same?.review ?? other.review!,
  };
}

let french: Record<string, string> | null = null;
/** A phase of a base method in French; a person's own method is already in their words (spec 072). */
export function inFrench(text: string): string {
  french ??= parse(readFileSync(join(import.meta.dirname, 'fr.yaml'), 'utf8')) as Record<
    string,
    string
  >;
  return french[text] ?? text;
}
