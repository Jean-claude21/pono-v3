import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const CATALOG = join(import.meta.dirname, 'catalog');
const APP = join(CATALOG, 'app');
const FEATURES = join(CATALOG, 'features');

/** Where the ready features are written in the sandbox, from the agent's home (`~/.pono/features`). */
export const FEATURES_ROOT = '.pono/features';

/** The starting points a new project can have; `none` is an empty repository, as before 023. */
export const STARTERS = ['app', 'none'] as const;
export type Starter = (typeof STARTERS)[number];

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === 'node_modules') return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const posix = (path: string) => path.split('\\').join('/');

/**
 * The starter's files for a new project: `.gitignore` from `gitignore.txt`, the project's name and
 * idea written into `src/site.ts`. `AGENTS.part.md` is returned apart, to join Pono's AGENTS.md.
 */
export function starterFiles(project: { name: string; idea: string }): {
  files: { path: string; content: string }[];
  agents: string;
} {
  const files: { path: string; content: string }[] = [];
  let agents = '';
  for (const file of walk(APP)) {
    const path = posix(relative(APP, file));
    let content = readFileSync(file, 'utf8');
    if (path === 'AGENTS.part.md') {
      agents = content;
      continue;
    }
    if (path === 'src/site.ts')
      content = content
        .replace("'{{name}}'", JSON.stringify(project.name))
        .replace("'{{idea}}'", JSON.stringify(project.idea));
    files.push({ path: path === 'gitignore.txt' ? '.gitignore' : path, content });
  }
  // Ready to go online (025), to tell what breaks there (028), who comes (041) and its own figures (041b).
  for (const id of ['hosting', 'errors', 'audience', 'figures']) {
    const root = join(FEATURES, id, 'files');
    for (const file of walk(root))
      files.push({ path: posix(relative(root, file)), content: readFileSync(file, 'utf8') });
  }
  return { files, agents };
}

/** The ready features: id and the first line of their README (what they are for). */
export function readyFeatures(): { id: string; summary: string }[] {
  return readdirSync(FEATURES)
    .filter((id) => statSync(join(FEATURES, id)).isDirectory())
    .sort()
    .map((id) => {
      const title = readFileSync(join(FEATURES, id, 'README.md'), 'utf8').split('\n')[0] ?? '';
      return { id, summary: title.replace(/^#\s*/, '').replace(/^[a-z-]+\s+—\s+/, '') };
    });
}

/** Every file of every ready feature, under `<root>/<id>/…`, for the sandbox. */
export function readyFeatureFiles(
  root: string = FEATURES_ROOT,
): { path: string; content: string }[] {
  return readyFeatures().flatMap(({ id }) =>
    walk(join(FEATURES, id)).map((file) => ({
      path: `${root}/${id}/${posix(relative(join(FEATURES, id), file))}`,
      content: readFileSync(file, 'utf8'),
    })),
  );
}

/** The note the agent reads: what exists and how to use it. */
export function readyFeaturesNote(root: string = FEATURES_ROOT): string {
  const list = readyFeatures()
    .map((f) => `${f.id} (${f.summary})`)
    .join('; ');
  return `Ready features, tested by Pono, to copy instead of writing them again: ${list}. Each is in ${root}/<id>/: read its README.md, copy its files/ into the project, ask for its secrets with request_secret, update src/site.ts as it says.`;
}
