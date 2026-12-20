import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/** Where the skills live: one folder per skill, its SKILL.md, its licence and its references. */
const CATALOG = join(import.meta.dirname, 'catalog');

/** The skills Pono can install, by name. */
export function skillNames(): string[] {
  return readdirSync(CATALOG)
    .filter((name) => statSync(join(CATALOG, name)).isDirectory())
    .sort();
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

/**
 * The files of the named skills, each under `<root>/<skill>/…`; an unknown name is left out and
 * listed in `missing`, never invented.
 */
export function skillFiles(
  names: readonly string[],
  root: string,
): { files: { path: string; content: string }[]; missing: string[] } {
  const known = new Set(skillNames());
  const files: { path: string; content: string }[] = [];
  const missing: string[] = [];
  for (const name of new Set(names)) {
    if (!known.has(name)) {
      missing.push(name);
      continue;
    }
    for (const file of walk(join(CATALOG, name))) {
      const inside = relative(join(CATALOG, name), file).split('\\').join('/');
      files.push({ path: `${root}/${name}/${inside}`, content: readFileSync(file, 'utf8') });
    }
  }
  return { files, missing };
}
