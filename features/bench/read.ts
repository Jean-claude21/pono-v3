import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readYaml } from '@pono/plan';
import { checkReference, type Reference } from './domain.ts';

const REFERENCES_DIR = join(import.meta.dirname, 'references');

/** The bench's references: the files of `references/`, in the order of their names. */
export function readReferences(dir: string = REFERENCES_DIR): Reference[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith('.yaml'))
    .sort()
    .map((name) => {
      const parsed = readYaml(readFileSync(join(dir, name), 'utf8'));
      if (!parsed.ok) throw new Error(`bench reference ${name}: ${parsed.message}`);
      const checked = checkReference(parsed.value);
      if (!checked.ok) throw new Error(`bench reference ${name}: ${checked.problems.join(' ')}`);
      return checked.reference;
    });
}

/** The skills' fingerprint: SHA-256 of every file's path and content, in path order. */
export function fingerprint(files: readonly { path: string; content: string }[]): string {
  const hash = createHash('sha256');
  for (const file of [...files].sort((a, b) => a.path.localeCompare(b.path))) {
    hash.update(file.path);
    hash.update('\0');
    hash.update(file.content);
    hash.update('\0');
  }
  return hash.digest('hex');
}
