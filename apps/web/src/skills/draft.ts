import { isSkillPath, type SkillFile } from '@pono/contracts';

/** The file every agent opens first: it stays, under this name. */
export const MAIN_FILE = 'SKILL.md';

/** Why a file cannot take this name, with the code the API would answer; null when it can. */
export function nameProblem(files: readonly SkillFile[], path: string): string | null {
  if (!isSkillPath(path)) return 'skill_path';
  const wanted = path.toLowerCase();
  const taken = files.some(({ path: other }) => {
    const name = other.toLowerCase();
    return name === wanted || name.startsWith(`${wanted}/`) || wanted.startsWith(`${name}/`);
  });
  return taken ? 'skill_twice' : null;
}

export const renamed = (files: readonly SkillFile[], from: string, to: string): SkillFile[] =>
  files.map((f) => (f.path === from ? { ...f, path: to } : f));

/** Typed text keeps the line ends the file came with: a text field only knows `\n`. */
export const written = (files: readonly SkillFile[], path: string, text: string): SkillFile[] =>
  files.map((f) =>
    f.path === path
      ? { ...f, content: f.content.includes('\r\n') ? text.replaceAll('\n', '\r\n') : text }
      : f,
  );

/** The same files, whatever their order. */
export function sameFiles(a: readonly SkillFile[], b: readonly SkillFile[]): boolean {
  const known = new Map(a.map((f) => [f.path, f]));
  return (
    a.length === b.length &&
    b.every((f) => {
      const other = known.get(f.path);
      return other?.content === f.content && other.encoding === f.encoding;
    })
  );
}

const folderOf = (path: string) => path.slice(0, path.lastIndexOf('/') + 1);

/** The files by folder: those at the top first, the main one before all. */
export function foldersOf(files: readonly SkillFile[]): { folder: string; files: SkillFile[] }[] {
  const folders = new Map<string, SkillFile[]>([['', []]]);
  const sorted = [...files].sort((a, b) =>
    a.path === MAIN_FILE ? -1 : b.path === MAIN_FILE ? 1 : a.path.localeCompare(b.path),
  );
  for (const file of sorted) {
    const folder = folderOf(file.path);
    folders.set(folder, [...(folders.get(folder) ?? []), file]);
  }
  return [...folders]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([folder, inside]) => ({ folder: folder.slice(0, -1), files: inside }));
}

/** The file of the skill a text speaks of, from its own folder first, then from the top. */
export function fileNamed(
  files: readonly SkillFile[],
  from: string,
  said: string,
): SkillFile | null {
  const bare = said.replace(/[?#].*$/, '');
  if (!bare || /^[a-z][a-z0-9+.-]*:|^\//i.test(bare)) return null;
  for (const base of [folderOf(from), '']) {
    const parts: string[] = [];
    let name = base + bare;
    try {
      name = decodeURIComponent(name);
    } catch {
      // Not an encoded address: taken as it is.
    }
    for (const part of name.split('/')) {
      if (part === '..') parts.pop();
      else if (part && part !== '.') parts.push(part);
    }
    const found = files.find((f) => f.path === parts.join('/'));
    if (found) return found;
  }
  return null;
}

const KIND: Record<string, string> = { png: 'png', jpg: 'jpeg', jpeg: 'jpeg', webp: 'webp' };
/** The address a browser shows a picture from. */
export const pictureAddress = (file: SkillFile): string =>
  `data:image/${KIND[file.path.split('.').pop()!.toLowerCase()] ?? 'png'};base64,${file.content}`;
