import type { ImageSource } from '@pono/contracts';

/** A project keeps 24 photos at most; each is reduced to this width before it is kept. */
export const PHOTO_LIMIT = 24;
export const PHOTO_MAX_WIDTH = 2000;
/** What a sent photo may weigh before it is reduced. */
export const PHOTO_MAX_BYTES = 15 * 1024 * 1024;
/** A placed image is reduced to this width: enough for a full-width section. */
export const PLACED_MAX_WIDTH = 1600;
/** The agent sees small previews when it chooses. */
export const PREVIEW_WIDTH = 320;
/** Generated images per project and per day (a central cost). */
export const GENERATE_PER_DAY = 20;
/** The credits file, at the repository's root. */
export const CREDITS_FILE = 'CREDITS.md';

/** Only licences that allow any use, a change of size and a sale, with a credit at most. */
export const LIBRARY_LICENCES = ['cc0', 'pdm', 'by'] as const;
export type LibraryLicence = (typeof LIBRARY_LICENCES)[number];

const EXTENSIONS: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  png: 'image/png',
};

/** One image the agent may choose, from the person's photos or the library. */
export interface ImageCandidate {
  /** `photo:<uuid>` or `library:<id>`. */
  id: string;
  source: Exclude<ImageSource, 'generate'>;
  title: string;
  creator: string | null;
  licence: string | null;
  licenceUrl: string | null;
  pageUrl: string | null;
  width: number;
  height: number;
}

/**
 * A path inside the repository for an image: relative, no `..`, an image extension. Returns the
 * format to write, or `null` when the path is refused.
 */
export function imagePath(path: string): { path: string; mime: string } | null {
  const clean = path.trim().replace(/^\.\//, '');
  if (!clean || clean.length > 200 || clean.startsWith('/') || clean.includes('\\')) return null;
  const parts = clean.split('/');
  if (parts.some((p) => !p || p === '.' || p === '..' || p.startsWith('.git'))) return null;
  if (!/^[\w./-]+$/.test(clean)) return null;
  const ext = clean.split('.').pop()?.toLowerCase() ?? '';
  const mime = EXTENSIONS[ext];
  return mime ? { path: clean, mime } : null;
}

const LICENCE_NAMES: Record<string, string> = {
  cc0: 'CC0',
  pdm: 'Public Domain Mark',
  by: 'CC BY',
};

/** The licence as people write it: « CC BY 2.0 ». */
export function licenceName(code: string, version?: string | null): string {
  const name = LICENCE_NAMES[code] ?? code.toUpperCase();
  return version && code === 'by' ? `${name} ${version}` : name;
}

/** Whether the licence asks for a credit on the site itself. */
export const needsVisibleCredit = (code: string | null) => code === 'by';

/** One line of `CREDITS.md`. */
export function creditLine(
  path: string,
  image:
    | { source: 'photos' }
    | { source: 'generate'; model: string }
    | {
        source: 'library';
        title: string;
        creator: string | null;
        licence: string;
        licenceUrl: string | null;
        pageUrl: string | null;
      },
): string {
  if (image.source === 'photos') return `- \`${path}\`: photo given by the project's owner.`;
  if (image.source === 'generate') return `- \`${path}\`: generated image (${image.model}).`;
  const by = image.creator ? ` by ${image.creator}` : '';
  const licence = image.licenceUrl ? `[${image.licence}](${image.licenceUrl})` : image.licence;
  const page = image.pageUrl ? ` Source: ${image.pageUrl}` : '';
  return `- \`${path}\`: « ${image.title} »${by}, ${licence}.${page}`;
}

/** The credits file with one more line; a line for the same path replaces the old one. */
export function withCredit(current: string | null, path: string, line: string): string {
  const head = '# Credits\n\nImages of the site and where they come from.\n\n';
  const lines = (current ?? '')
    .split('\n')
    .filter((l) => l.startsWith('- '))
    .filter((l) => !l.startsWith(`- \`${path}\``));
  return `${head}${[...lines, line].join('\n')}\n`;
}

/** What the agent is told about images (C7). */
export function imagesNote(sources: readonly ImageSource[]): string {
  const said: Record<ImageSource, string> = {
    photos:
      "find_images with source « photos » gives the person's own photos for this project: prefer them",
    library:
      'find_images with source « library » searches free photos (CC0, public domain, CC BY) with their credits',
    generate:
      'generate_image makes an image from a description when nothing fits; never ask for text, letters or logos in it',
  };
  if (!sources.length)
    return 'This project uses no image source: keep to the images already in the repository.';
  return [
    'Images: the sandbox cannot download anything, so Pono fetches images for you.',
    `${sources.map((s) => said[s]).join('; ')}.`,
    `place_image puts a chosen image in the repository at the path you give, reduced, and writes its credit in ${CREDITS_FILE}.`,
    'Never draw a photograph in SVG or CSS. For a CC BY image, show its credit on the site (a footer line or a credits page).',
  ].join(' ');
}
