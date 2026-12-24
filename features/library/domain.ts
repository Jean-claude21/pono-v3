import { z } from 'zod';

export const FILES_MAX = 60;
export const BYTES_MAX = 600_000;
/** Pictures (spec 055): one, and all those of a skill. */
export const IMAGE_MAX = 1_000_000;
export const IMAGES_MAX = 4_000_000;
/** At most this many skills of their own for one person. */
export const OWN_MAX = 50;

export interface SkillFile {
  path: string;
  content: string;
  /** An image: its bytes in base64. */
  encoding?: 'base64' | undefined;
}
export interface RawFile {
  path: string;
  bytes: Uint8Array;
}

export const FileList = z.array(
  z.object({
    path: z.string().max(400),
    content: z.string(),
    encoding: z.literal('base64').optional(),
  }),
);

export const PONO_KEY = 'pono.';
export const ponoKey = (name: string) => `${PONO_KEY}${name}`;

/** Files no skill needs: the machine's, the version control's, installed packages. */
const NOISE = /(^|\/)(\.git|__MACOSX|node_modules|\.DS_Store|Thumbs\.db)(\/|$)/;
const decoder = new TextDecoder('utf-8', { fatal: true });

/** The text of a file, or null when it is not text. */
export function textOf(bytes: Uint8Array): string | null {
  if (bytes.includes(0)) return null;
  try {
    return decoder.decode(bytes).replace(/^\uFEFF/, '');
  } catch {
    return null;
  }
}

const starts = (bytes: Uint8Array, at: number, text: string) =>
  [...text].every((letter, i) => bytes[at + i] === letter.charCodeAt(0));

/** Whether these bytes are the picture their name says: PNG, JPEG or WebP. */
export function isImage(path: string, bytes: Uint8Array): boolean {
  const kind = /\.(png|jpe?g|webp)$/i.exec(path)?.[1]?.toLowerCase();
  if (kind === 'png') return bytes[0] === 0x89 && starts(bytes, 1, 'PNG\r\n\u001a\n');
  if (kind === 'webp') return starts(bytes, 0, 'RIFF') && starts(bytes, 8, 'WEBP');
  return !!kind && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

/** A path inside the skill's folder and nowhere else, readable by any system. */
export const safePath = (path: string): boolean =>
  /^[\p{L}\p{N}._ @+()-]+(\/[\p{L}\p{N}._ @+()-]+)*$/u.test(path) &&
  path.length <= 200 &&
  !path.split('/').some((part) => /^\.+$/.test(part) || part.trim() !== part);

export type SkillProblem =
  'skill_no_file' | 'skill_no_description' | 'skill_too_large' | 'skill_path' | 'skill_twice';

/** The folders that hold a SKILL.md, shortest first. */
export function skillFolders(paths: readonly string[]): string[] {
  return paths
    .filter((p) => /(^|\/)SKILL\.md$/i.test(p) && !NOISE.test(p))
    .map((p) => p.slice(0, -'SKILL.md'.length))
    .sort((a, b) => a.length - b.length || a.localeCompare(b));
}

const slug = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);

/** What the SKILL.md says of itself, given its header already read as data. */
export function headerOf(
  header: unknown,
  body: string,
  folder: string,
): { name: string; description: string } | null {
  const data = (header && typeof header === 'object' ? header : {}) as Record<string, unknown>;
  const name = slug(String(data.name ?? '') || folder);
  const said = typeof data.description === 'string' ? data.description : '';
  // Without a header, its first sentence says what it is for.
  const first = body.split('\n').find((l) => l.trim() && !l.startsWith('#')) ?? '';
  const description = (said || first).replace(/\s+/g, ' ').trim().slice(0, 1024);
  return name && description ? { name, description } : null;
}

/** The header between `---` lines, and the rest. */
export function splitHeader(text: string): { header: string; body: string } {
  const found = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  return found
    ? { header: found[1]!, body: text.slice(found[0].length) }
    : { header: '', body: text };
}

/**
 * The files of the skill in `folder`: text and pictures, inside the folder, within the limits. What
 * is neither, or a picture too heavy, is named in `left`.
 */
export function filesIn(
  files: readonly RawFile[],
  folder: string,
): { files: SkillFile[]; left: string[] } | { problem: SkillProblem } {
  const kept: SkillFile[] = [];
  const left: string[] = [];
  const names = new Set<string>();
  let bytes = 0;
  let pictures = 0;
  for (const file of files) {
    if (!file.path.startsWith(folder) || NOISE.test(file.path)) continue;
    const said = file.path.slice(folder.length);
    if (!safePath(said)) return { problem: 'skill_path' };
    const path = /^SKILL\.md$/i.test(said) ? 'SKILL.md' : said;
    const content = textOf(file.bytes);
    if (content === null && (file.bytes.length > IMAGE_MAX || !isImage(path, file.bytes))) {
      left.push(path);
      continue;
    }
    // Some systems hold « A.md » and « a.md » as one file.
    if (names.has(path.toLowerCase())) return { problem: 'skill_twice' };
    names.add(path.toLowerCase());
    if (content === null) {
      pictures += file.bytes.length;
      kept.push({ path, content: Buffer.from(file.bytes).toString('base64'), encoding: 'base64' });
    } else {
      bytes += file.bytes.length;
      kept.push({ path, content });
    }
    if (bytes > BYTES_MAX || pictures > IMAGES_MAX || kept.length > FILES_MAX)
      return { problem: 'skill_too_large' };
  }
  if (!kept.some((f) => f.path === 'SKILL.md')) return { problem: 'skill_no_file' };
  // One name cannot be a file and a folder.
  const isFolder = (part: string, i: number, parts: string[]) =>
    i < parts.length - 1 && names.has(parts.slice(0, i + 1).join('/'));
  if ([...names].some((name) => name.split('/').some(isFolder))) return { problem: 'skill_twice' };
  kept.sort((a, b) =>
    a.path === 'SKILL.md' ? -1 : b.path === 'SKILL.md' ? 1 : a.path.localeCompare(b.path),
  );
  return { files: kept, left };
}

/** `owner/name`, or an address of the code host, with its branch and folder when it has them. */
export function repositoryOf(
  typed: string,
  host: string,
): { repository: string; ref: string | null; folder: string } | null {
  const raw = typed.trim().replace(/\.git$/, '');
  let path = raw;
  if (/^https?:\/\//i.test(raw) || raw.startsWith('www.')) {
    const full = raw.startsWith('www.') ? `https://${raw}` : raw;
    if (!URL.canParse(full)) return null;
    if (new URL(full).hostname.replace(/^www\./, '') !== host) return null;
    path = decodeURIComponent(new URL(full).pathname).replace(/^\/+|\/+$/g, '');
  }
  const [owner, name, kind, ref, ...rest] = path.split('/');
  const part = /^[A-Za-z0-9._-]{1,100}$/;
  if (!owner || !name || !part.test(owner) || !part.test(name)) return null;
  if (!kind) return { repository: `${owner}/${name}`, ref: null, folder: '' };
  if (!['tree', 'blob'].includes(kind) || !ref || !/^[A-Za-z0-9._-]{1,100}$/.test(ref)) return null;
  const folder = rest.join('/').replace(/\/?SKILL\.md$/i, '');
  return { repository: `${owner}/${name}`, ref, folder };
}

/** Why a skill is on, or null when it is off. */
export type Why = 'always' | 'method' | 'person' | null;
export function stateOf(
  skill: { always: boolean; proposed: boolean },
  said: boolean | undefined,
): { on: boolean; why: Why } {
  if (skill.always) return { on: true, why: 'always' };
  if (said !== undefined && said !== skill.proposed)
    return { on: said, why: said ? 'person' : null };
  return { on: skill.proposed, why: skill.proposed ? 'method' : null };
}
