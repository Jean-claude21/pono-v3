import type { ImageSource, PhotosResponse, ProjectPhoto } from '@pono/contracts';
import { AppError, recordJournal, withAccount, withSystem, type Database } from '@pono/platform';
import { findProject } from '@pono/projects';
import {
  GENERATE_PER_DAY,
  LIBRARY_LICENCES,
  licenceName,
  PHOTO_LIMIT,
  PHOTO_MAX_BYTES,
  PHOTO_MAX_WIDTH,
  PLACED_MAX_WIDTH,
  PREVIEW_WIDTH,
  type ImageCandidate,
} from './domain.ts';
import type {
  ImageBytes,
  ImageCodec,
  ImageFetcher,
  ImageGenerator,
  ImageLibrary,
  LibraryImage,
} from './ports.ts';

export interface ImagesDeps {
  db: Database;
  codec: ImageCodec;
  /** Absent: photos can only be sent as files. */
  fetcher?: ImageFetcher | undefined;
  /** Absent: no free library. */
  library?: ImageLibrary | undefined;
  /** Absent: no generation. */
  generator?: ImageGenerator | undefined;
}

interface Person {
  id: string;
}

interface PhotoRow {
  id: string;
  description: string;
  width: number;
  height: number;
  created_at: Date;
}

const toPhoto = (row: PhotoRow): ProjectPhoto => ({
  id: row.id,
  description: row.description,
  width: row.width,
  height: row.height,
  createdAt: row.created_at.toISOString(),
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The project's photos, oldest first. */
export async function listPhotos(
  deps: ImagesDeps,
  person: Person,
  slug: string,
): Promise<PhotosResponse> {
  const project = await findProject(deps.db, person.id, slug);
  const photos = await withAccount(deps.db, person.id, async (c) => {
    const found = await c.query<PhotoRow>(
      `select id, description, width, height, created_at from photos
       where project_id = $1 order by created_at, id`,
      [project.id],
    );
    return found.rows.map(toPhoto);
  });
  return { photos, limit: PHOTO_LIMIT };
}

/**
 * Keeps a photo the person gave (C2): from the bytes of a file, or fetched at a public HTTPS
 * address. Reduced and stripped of its metadata before it is kept; 24 per project at most.
 */
export async function addPhoto(
  deps: ImagesDeps,
  person: Person,
  slug: string,
  input: { bytes?: Buffer; url?: string; description?: string; source: 'console' | 'assistant' },
): Promise<{ photo: ProjectPhoto; count: number }> {
  const project = await findProject(deps.db, person.id, slug);
  const count = await photoCount(deps.db, person.id, project.id);
  if (count >= PHOTO_LIMIT) throw new AppError('photos_full', 409);
  let bytes = input.bytes;
  if (!bytes && input.url) {
    if (!deps.fetcher) throw new AppError('address_refused', 422);
    bytes = await deps.fetcher.fetch(input.url, PHOTO_MAX_BYTES).catch((error: unknown) => {
      const code = error instanceof Error ? error.message : '';
      if (code === 'too_large') throw new AppError('too_large', 413);
      if (code === 'not_an_image') throw new AppError('not_an_image', 422);
      throw new AppError('address_refused', 422);
    });
  }
  if (!bytes?.length) throw new AppError('not_an_image', 422);
  if (bytes.length > PHOTO_MAX_BYTES) throw new AppError('too_large', 413);
  const image = await deps.codec
    .reduce(bytes, { maxWidth: PHOTO_MAX_WIDTH, mime: 'image/jpeg' })
    .catch(() => {
      throw new AppError('not_an_image', 422);
    });
  const description = (input.description ?? '').trim().slice(0, 300);
  const photo = await withAccount(deps.db, person.id, async (c) => {
    const row = await c.query<PhotoRow>(
      `insert into photos (project_id, account_id, description, mime, width, height, bytes)
       values ($1, $2, $3, $4, $5, $6, $7)
       returning id, description, width, height, created_at`,
      [project.id, person.id, description, image.mime, image.width, image.height, image.bytes],
    );
    await recordJournal(c, {
      accountId: person.id,
      actor: person.id,
      kind: 'photo.added',
      subject: project.id,
      data: { photo: row.rows[0]!.id, source: input.source },
    });
    return toPhoto(row.rows[0]!);
  });
  return { photo, count: count + 1 };
}

async function photoCount(db: Database, accountId: string, projectId: string): Promise<number> {
  return withAccount(db, accountId, async (c) => {
    const found = await c.query<{ n: string }>(
      'select count(*) as n from photos where project_id = $1',
      [projectId],
    );
    return Number(found.rows[0]?.n ?? 0);
  });
}

async function ownPhoto(deps: ImagesDeps, person: Person, slug: string, id: string) {
  const project = await findProject(deps.db, person.id, slug);
  if (!UUID.test(id)) throw new AppError('not_found', 404);
  return { project };
}

/** The person writes what the photo shows (the agent reads it to choose). */
export async function describePhoto(
  deps: ImagesDeps,
  person: Person,
  slug: string,
  id: string,
  description: string,
): Promise<ProjectPhoto> {
  const { project } = await ownPhoto(deps, person, slug, id);
  const row = await withAccount(deps.db, person.id, async (c) => {
    const found = await c.query<PhotoRow>(
      `update photos set description = $3 where id = $1 and project_id = $2
       returning id, description, width, height, created_at`,
      [id, project.id, description.trim().slice(0, 300)],
    );
    return found.rows[0];
  });
  if (!row) throw new AppError('not_found', 404);
  return toPhoto(row);
}

/** Removes a photo; an image already placed in the repository stays there. */
export async function removePhoto(
  deps: ImagesDeps,
  person: Person,
  slug: string,
  id: string,
): Promise<void> {
  const { project } = await ownPhoto(deps, person, slug, id);
  const removed = await withAccount(deps.db, person.id, async (c) => {
    const found = await c.query('delete from photos where id = $1 and project_id = $2', [
      id,
      project.id,
    ]);
    if (found.rowCount)
      await recordJournal(c, {
        accountId: person.id,
        actor: person.id,
        kind: 'photo.removed',
        subject: project.id,
        data: { photo: id },
      });
    return found.rowCount ?? 0;
  });
  if (!removed) throw new AppError('not_found', 404);
}

/** A photo's bytes for its owner: full, or a preview for the console. */
export async function photoFile(
  deps: ImagesDeps,
  person: Person,
  slug: string,
  id: string,
  size: 'full' | 'preview',
): Promise<{ mime: string; bytes: Buffer }> {
  const { project } = await ownPhoto(deps, person, slug, id);
  const row = await withAccount(deps.db, person.id, async (c) => {
    const found = await c.query<{ mime: string; bytes: Buffer }>(
      'select mime, bytes from photos where id = $1 and project_id = $2',
      [id, project.id],
    );
    return found.rows[0];
  });
  if (!row) throw new AppError('not_found', 404);
  if (size === 'full') return row;
  const preview = await deps.codec.reduce(row.bytes, { maxWidth: 480, mime: 'image/webp' });
  return { mime: preview.mime, bytes: preview.bytes };
}

// The agent's side (spec 018b): a running work of the project asks; Pono acts as the system, for
// the project's owner. Each answer is one sentence when something is refused.

export interface AgentScope {
  projectId: string;
  accountId: string;
  /** The sources the project's method allows, in order. */
  sources: readonly ImageSource[];
}

export type Found =
  { ok: true; candidates: ImageCandidate[]; previews: ImageBytes[] } | { ok: false; text: string };

/** The candidates of a source, each with a small preview the agent sees (C4). */
export async function findImages(
  deps: ImagesDeps,
  scope: AgentScope,
  input: { source: string; query: string; count?: number },
): Promise<Found> {
  const source =
    input.source === 'library' ? 'library' : input.source === 'photos' ? 'photos' : null;
  if (!source) return { ok: false, text: 'The source is « photos » or « library ».' };
  if (!scope.sources.includes(source))
    return {
      ok: false,
      text: `The project's method does not use the source « ${source} »: its sources are ${scope.sources.join(', ') || 'none'}.`,
    };
  const count = Math.min(Math.max(Number(input.count) || 4, 1), 6);
  if (source === 'photos') {
    const rows = await withSystem(deps.db, async (c) => {
      const found = await c.query<PhotoRow & { bytes: Buffer }>(
        `select id, description, width, height, created_at, bytes from photos
         where project_id = $1 and account_id = $2 order by created_at, id limit 24`,
        [scope.projectId, scope.accountId],
      );
      return found.rows;
    });
    if (!rows.length)
      return {
        ok: false,
        text: 'The person has given no photo for this project yet. Use another source, and tell the person they can add photos.',
      };
    // Photos whose description shares a word with the query come first.
    const words = input.query
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length > 2);
    const score = (d: string) => words.filter((w) => d.toLowerCase().includes(w)).length;
    const chosen = [...rows]
      .sort((a, b) => score(b.description) - score(a.description))
      .slice(0, count);
    const previews = await Promise.all(
      chosen.map((r) =>
        deps.codec.reduce(r.bytes, { maxWidth: PREVIEW_WIDTH, mime: 'image/jpeg' }),
      ),
    );
    return {
      ok: true,
      candidates: chosen.map((r) => ({
        id: `photo:${r.id}`,
        source: 'photos',
        title: r.description || 'Photo without description',
        creator: null,
        licence: null,
        licenceUrl: null,
        pageUrl: null,
        width: r.width,
        height: r.height,
      })),
      previews,
    };
  }
  if (!deps.library) return { ok: false, text: 'The free library is not available right now.' };
  const query = input.query.trim().slice(0, 100);
  if (!query) return { ok: false, text: 'Say what the image should show, in a few words.' };
  const found = await deps.library.search(query, count).catch(() => null);
  if (!found)
    return { ok: false, text: 'The free library did not answer; try again or use another source.' };
  const allowed = found.filter((i) => (LIBRARY_LICENCES as readonly string[]).includes(i.licence));
  if (!allowed.length)
    return { ok: false, text: `No free photo for « ${query} »: try other words, in English.` };
  const fetched = await Promise.all(
    allowed.map((i) => deps.library!.fetch(i.id, 'preview').catch(() => null)),
  );
  const pairs = allowed
    .map((image, i) => ({ image, bytes: fetched[i]?.bytes }))
    .filter((p): p is { image: LibraryImage; bytes: Buffer } => !!p.bytes);
  const previews = await Promise.all(
    pairs.map((p) =>
      deps.codec.reduce(p.bytes, { maxWidth: PREVIEW_WIDTH, mime: 'image/jpeg' }).catch(() => null),
    ),
  );
  const kept = pairs
    .map((p, i) => ({ ...p, preview: previews[i] }))
    .filter((p): p is typeof p & { preview: ImageBytes } => !!p.preview);
  if (!kept.length) return { ok: false, text: 'The free library did not answer; try again.' };
  return {
    ok: true,
    candidates: kept.map(({ image }) => ({
      id: `library:${image.id}`,
      source: 'library',
      title: image.title,
      creator: image.creator,
      licence: licenceName(image.licence, image.licenceVersion),
      licenceUrl: image.licenceUrl,
      pageUrl: image.pageUrl,
      width: image.width,
      height: image.height,
    })),
    previews: kept.map((p) => p.preview),
  };
}

export type Taken =
  | {
      ok: true;
      image: ImageBytes;
      credit:
        | { source: 'photos' }
        | { source: 'generate'; model: string }
        | {
            source: 'library';
            title: string;
            creator: string | null;
            licence: string;
            licenceCode: string;
            licenceUrl: string | null;
            pageUrl: string | null;
          };
    }
  | { ok: false; text: string };

/** The full image of a candidate, reduced for the site in the path's format (C5). */
export async function takeImage(
  deps: ImagesDeps,
  scope: AgentScope,
  input: { id: string; mime: string },
): Promise<Taken> {
  const [kind, ref = ''] = input.id.split(/:(.*)/s);
  if (kind === 'photo' && scope.sources.includes('photos') && UUID.test(ref)) {
    const row = await withSystem(deps.db, async (c) => {
      const found = await c.query<{ bytes: Buffer }>(
        'select bytes from photos where id = $1 and project_id = $2 and account_id = $3',
        [ref, scope.projectId, scope.accountId],
      );
      return found.rows[0];
    });
    if (!row) return { ok: false, text: 'This photo is no longer in the project.' };
    const image = await deps.codec.reduce(row.bytes, {
      maxWidth: PLACED_MAX_WIDTH,
      mime: input.mime,
    });
    return { ok: true, image, credit: { source: 'photos' } };
  }
  if (kind === 'library' && scope.sources.includes('library') && deps.library && ref) {
    const found = await deps.library.fetch(ref, 'full').catch(() => null);
    if (!found || !(LIBRARY_LICENCES as readonly string[]).includes(found.image.licence))
      return { ok: false, text: 'This image is no longer available: choose another.' };
    const image = await deps.codec.reduce(found.bytes, {
      maxWidth: PLACED_MAX_WIDTH,
      mime: input.mime,
    });
    return {
      ok: true,
      image,
      credit: {
        source: 'library',
        title: found.image.title,
        creator: found.image.creator,
        licence: licenceName(found.image.licence, found.image.licenceVersion),
        licenceCode: found.image.licence,
        licenceUrl: found.image.licenceUrl,
        pageUrl: found.image.pageUrl,
      },
    };
  }
  return { ok: false, text: 'Unknown image: use an id given by find_images.' };
}

/** A generated image, within the daily limit of the project (C6). */
export async function generateImage(
  deps: ImagesDeps,
  scope: AgentScope,
  input: { prompt: string; shape?: string; mime: string },
): Promise<Taken> {
  if (!scope.sources.includes('generate'))
    return {
      ok: false,
      text: `The project's method does not use generation: its sources are ${scope.sources.join(', ') || 'none'}.`,
    };
  if (!deps.generator) return { ok: false, text: 'Generation is not available right now.' };
  const prompt = input.prompt.trim().slice(0, 600);
  if (prompt.length < 8) return { ok: false, text: 'Describe the image in one sentence.' };
  const used = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ n: string }>(
      `select count(*) as n from image_uses
       where project_id = $1 and source = 'generate' and created_at > now() - interval '1 day'`,
      [scope.projectId],
    );
    return Number(found.rows[0]?.n ?? 0);
  });
  if (used >= GENERATE_PER_DAY)
    return {
      ok: false,
      text: `This project has generated ${GENERATE_PER_DAY} images in the last day: use the person's photos or the free library, or keep a placeholder.`,
    };
  const shape = input.shape === 'portrait' || input.shape === 'square' ? input.shape : 'landscape';
  const bytes = await deps.generator.generate(prompt, shape).catch(() => null);
  if (!bytes)
    return {
      ok: false,
      text: 'Generation failed this time; try again once, or use another source.',
    };
  const image = await deps.codec.reduce(bytes, { maxWidth: PLACED_MAX_WIDTH, mime: input.mime });
  return { ok: true, image, credit: { source: 'generate', model: deps.generator.model } };
}

/** Writes down that an image was placed (the daily limit, and costs for the administration). */
export async function recordImageUse(
  db: Database,
  scope: AgentScope,
  input: { source: ImageSource; path: string },
): Promise<void> {
  await withSystem(db, async (c) => {
    await c.query(
      'insert into image_uses (project_id, account_id, source, path) values ($1, $2, $3, $4)',
      [scope.projectId, scope.accountId, input.source, input.path],
    );
    await recordJournal(c, {
      accountId: scope.accountId,
      actor: 'agent',
      kind: 'image.placed',
      subject: scope.projectId,
      data: { source: input.source, path: input.path },
    });
  });
}

/** How many photos a project has, for the assistant's status. */
export async function photosOfProject(db: Database, accountId: string, projectId: string) {
  return { count: await photoCount(db, accountId, projectId), limit: PHOTO_LIMIT };
}
