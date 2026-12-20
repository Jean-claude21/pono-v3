import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import { PROJECTS_MIGRATIONS } from '@pono/projects';
import {
  createDatabase,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  withSystem,
  type Database,
} from '@pono/platform';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import type { PhotosResponse, ProjectPhoto } from '@pono/contracts';
import {
  addPhoto,
  creditLine,
  findImages,
  generateImage,
  GENERATE_PER_DAY,
  imagePath,
  imagesNote,
  IMAGES_MIGRATIONS,
  imagesRoutes,
  recordImageUse,
  takeImage,
  withCredit,
  type ImageCodec,
  type ImageLibrary,
  type ImagesDeps,
} from './index.ts';

describe('image paths, credits and the agent note (018b)', () => {
  it('accepts a path inside the repository with an image extension only (C5)', () => {
    expect(imagePath('public/images/hero.jpg')).toEqual({
      path: 'public/images/hero.jpg',
      mime: 'image/jpeg',
    });
    expect(imagePath('./img/a.WEBP')).toEqual({ path: 'img/a.WEBP', mime: 'image/webp' });
    for (const refused of [
      '/etc/hero.jpg',
      '../hero.jpg',
      'a/../../b.jpg',
      '.git/hooks/x.png',
      'hero.svg',
      'hero.jpg; rm -rf x',
      "it's.jpg",
      '',
    ])
      expect(imagePath(refused), refused).toBeNull();
  });

  it('writes one credit line per image, a new one replacing the same path (C5)', () => {
    const line = creditLine('public/a.jpg', {
      source: 'library',
      title: 'Baguettes',
      creator: 'Ana',
      licence: 'CC BY 2.0',
      licenceUrl: 'https://creativecommons.org/licenses/by/2.0/',
      pageUrl: 'https://example.org/p/1',
    });
    expect(line).toBe(
      '- `public/a.jpg`: « Baguettes » by Ana, [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). Source: https://example.org/p/1',
    );
    const first = withCredit(null, 'public/a.jpg', line);
    expect(first.startsWith('# Credits\n')).toBe(true);
    const second = withCredit(
      first,
      'public/b.jpg',
      creditLine('public/b.jpg', { source: 'generate', model: 'M' }),
    );
    const third = withCredit(
      second,
      'public/a.jpg',
      creditLine('public/a.jpg', { source: 'photos' }),
    );
    expect(third.split('\n').filter((l) => l.startsWith('- '))).toEqual([
      '- `public/b.jpg`: generated image (M).',
      "- `public/a.jpg`: photo given by the project's owner.",
    ]);
  });

  it('tells the agent its sources, never to draw a photograph, credits for CC BY (C7)', () => {
    const note = imagesNote(['photos', 'library', 'generate']);
    expect(note).toContain("person's own photos");
    expect(note).toContain('Never draw a photograph in SVG or CSS');
    expect(note).toContain('never ask for text');
    expect(note).toContain('CC BY image, show its credit on the site');
    expect(imagesNote(['library'])).not.toContain('generate_image');
    expect(imagesNote([])).toContain('no image source');
  });
});

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';

/** A codec that reads « IMG:w:h » and refuses anything else, like a real one refuses non-images. */
const codec: ImageCodec = {
  async reduce(bytes, { maxWidth, mime }) {
    const [tag, w = '0', h = '0'] = bytes.toString().split(':');
    if (tag !== 'IMG') throw new Error('not an image');
    const width = Math.min(Number(w), maxWidth);
    const height = Math.round((Number(h) * width) / Number(w));
    return { bytes: Buffer.from(`IMG:${width}:${height}:${mime}`), mime, width, height };
  },
};

const library: ImageLibrary = {
  async search() {
    return [
      {
        id: 'a1',
        title: 'Bakery',
        creator: 'Ana',
        licence: 'by',
        licenceVersion: '2.0',
        licenceUrl: 'https://creativecommons.org/licenses/by/2.0/',
        pageUrl: 'https://example.org/a1',
        width: 3000,
        height: 2000,
      },
      {
        id: 'a2',
        title: 'Share alike',
        creator: null,
        licence: 'by-sa',
        licenceVersion: '4.0',
        licenceUrl: null,
        pageUrl: null,
        width: 800,
        height: 600,
      },
    ];
  },
  async fetch(id, size) {
    const [image] = (await this.search('', 2)).filter((i) => i.id === id);
    if (!image) return null;
    return { image, bytes: Buffer.from(size === 'full' ? 'IMG:3000:2000' : 'IMG:600:400') };
  },
};

describe.skipIf(!adminUrl)('photos and the agent images on a real Postgres (018b)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  let deps: ImagesDeps;
  const fetched: string[] = [];

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      PROJECTS_MIGRATIONS,
      IMAGES_MIGRATIONS,
    ]);
    deps = {
      db,
      codec,
      library,
      fetcher: {
        async fetch(url) {
          fetched.push(url);
          if (!url.startsWith('https://')) throw new Error('address_refused');
          if (url.endsWith('/big.jpg')) throw new Error('too_large');
          return Buffer.from(url.endsWith('/page') ? '<html>' : 'IMG:4000:3000');
        },
      },
      generator: { model: 'Test model', generate: async () => Buffer.from('IMG:1024:640') },
    };
    app = new Hono();
    app.route('/', imagesRoutes({ deps, publicUrl: PUBLIC }));
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  async function person(login: string, slug: string) {
    const { token, account } = await signIn(
      db,
      { provider: 'fake', subject: login, login, name: null, email: null },
      { adminLogins: [] },
    );
    await db.query("update accounts set terms_version = '2026-12-17' where id = $1", [account.id]);
    const project = await db.query<{ id: string }>(
      "insert into projects (account_id, slug, name, idea, state) values ($1, $2, $3, 'A shop', 'ready') returning id",
      [account.id, slug, slug],
    );
    return { cookie: `pono_session=${token}`, account, projectId: project.rows[0]!.id };
  }
  const call = (cookie: string, method: string, path: string, body?: BodyInit, type?: string) =>
    app.request(path, {
      method,
      headers: { cookie, origin: PUBLIC, 'content-type': type ?? 'application/json' },
      ...(body === undefined ? {} : { body }),
    });

  it('keeps a photo sent from the console, reduced, then describes and removes it (C2, C3)', async () => {
    const ana = await person('ana', 'bakery');
    const b64 = (text: string) => Buffer.from(text).toString('base64');
    const sent = await call(
      ana.cookie,
      'POST',
      '/v1/projects/bakery/photos',
      JSON.stringify({ data: b64('IMG:4000:3000'), description: 'Vitrine' }),
      'application/json',
    );
    expect(sent.status).toBe(201);
    const photo = (await sent.json()) as ProjectPhoto;
    expect(photo).toMatchObject({ description: 'Vitrine', width: 2000, height: 1500 });

    // A form of another site cannot post here; a file that is not an image is refused.
    const form = await call(ana.cookie, 'POST', '/v1/projects/bakery/photos', 'x', 'text/plain');
    expect(form.status).toBe(403);
    for (const data of [b64('not-an-image'), undefined]) {
      const broken = await call(
        ana.cookie,
        'POST',
        '/v1/projects/bakery/photos',
        JSON.stringify({ data }),
        'application/json',
      );
      expect(((await broken.json()) as { error: { code: string } }).error.code).toBe(
        'not_an_image',
      );
    }

    const described = await call(
      ana.cookie,
      'PATCH',
      `/v1/projects/bakery/photos/${photo.id}`,
      JSON.stringify({ description: '  Le comptoir  ' }),
      'application/json',
    );
    expect(((await described.json()) as ProjectPhoto).description).toBe('Le comptoir');

    const preview = await call(ana.cookie, 'GET', `/v1/projects/bakery/photos/${photo.id}/preview`);
    expect(preview.headers.get('content-type')).toBe('image/webp');
    expect(await preview.text()).toBe('IMG:480:360:image/webp');

    const listed = (await (
      await call(ana.cookie, 'GET', '/v1/projects/bakery/photos')
    ).json()) as PhotosResponse;
    expect(listed).toMatchObject({ limit: 24, photos: [{ id: photo.id }] });

    // Another account sees nothing and removes nothing.
    const bob = await person('bob', 'bob-shop');
    expect((await call(bob.cookie, 'GET', '/v1/projects/bakery/photos')).status).toBe(404);
    expect(
      (await call(bob.cookie, 'GET', `/v1/projects/bob-shop/photos/${photo.id}/full`)).status,
    ).toBe(404);
    expect(
      (await call(bob.cookie, 'DELETE', `/v1/projects/bob-shop/photos/${photo.id}`)).status,
    ).toBe(404);

    expect(
      (await call(ana.cookie, 'DELETE', `/v1/projects/bakery/photos/${photo.id}`)).status,
    ).toBe(204);
    const journal = await withSystem(db, (c) =>
      c.query<{ kind: string; data: Record<string, unknown> }>(
        "select kind, data from journal where kind like 'photo.%' order by id",
      ),
    );
    expect(journal.rows.map((r) => r.kind)).toEqual(['photo.added', 'photo.removed']);
    expect(journal.rows[0]!.data).toEqual({ photo: photo.id, source: 'console' });
  });

  it('takes a photo at a public address for the assistant and keeps 24 at most (C2)', async () => {
    const eve = await person('eve', 'florist');
    const added = await addPhoto(deps, eve.account, 'florist', {
      url: 'https://images.example.org/rose.jpg',
      description: 'Roses',
      source: 'assistant',
    });
    expect(added).toMatchObject({ count: 1, photo: { description: 'Roses', width: 2000 } });
    for (const [url, code] of [
      ['http://images.example.org/rose.jpg', 'address_refused'],
      ['https://images.example.org/big.jpg', 'too_large'],
      ['https://images.example.org/page', 'not_an_image'],
    ] as const)
      await expect(
        addPhoto(deps, eve.account, 'florist', { url, source: 'assistant' }),
      ).rejects.toMatchObject({ code });
    for (let i = 1; i < 24; i += 1)
      await addPhoto(deps, eve.account, 'florist', {
        bytes: Buffer.from('IMG:800:600'),
        source: 'console',
      });
    await expect(
      addPhoto(deps, eve.account, 'florist', {
        bytes: Buffer.from('IMG:800:600'),
        source: 'console',
      }),
    ).rejects.toMatchObject({ code: 'photos_full', status: 409 });
  });

  it('finds the photos (described first) and the library (open licences only), with previews (C4)', async () => {
    const tom = await person('tom', 'cafe');
    await addPhoto(deps, tom.account, 'cafe', {
      bytes: Buffer.from('IMG:3000:2000'),
      description: 'Terrasse',
      source: 'console',
    });
    await addPhoto(deps, tom.account, 'cafe', {
      bytes: Buffer.from('IMG:3000:2000'),
      description: 'Le comptoir et les croissants',
      source: 'console',
    });
    const scope = {
      projectId: tom.projectId,
      accountId: tom.account.id,
      sources: ['photos', 'library', 'generate'] as const,
    };

    const photos = await findImages(
      deps,
      { ...scope, sources: [...scope.sources] },
      { source: 'photos', query: 'croissants' },
    );
    expect(photos.ok && photos.candidates.map((c) => c.title)).toEqual([
      'Le comptoir et les croissants',
      'Terrasse',
    ]);
    expect(photos.ok && photos.previews[0]).toMatchObject({ width: 320, mime: 'image/jpeg' });

    const found = await findImages(
      deps,
      { ...scope, sources: [...scope.sources] },
      { source: 'library', query: 'bakery' },
    );
    expect(found.ok && found.candidates).toEqual([
      expect.objectContaining({ id: 'library:a1', licence: 'CC BY 2.0', creator: 'Ana' }),
    ]);
    expect(found.ok && found.previews).toHaveLength(1);

    const closed = await findImages(
      deps,
      { ...scope, sources: ['photos'] },
      { source: 'library', query: 'bakery' },
    );
    expect(closed).toEqual({
      ok: false,
      text: "The project's method does not use the source « library »: its sources are photos.",
    });
    const none = await findImages(
      deps,
      { ...scope, accountId: (await person('zoe', 'z')).account.id, sources: [...scope.sources] },
      { source: 'photos', query: 'x' },
    );
    expect(none.ok).toBe(false);
  });

  it("takes a candidate reduced in the asked format, and refuses unknown or other accounts' photos (C5)", async () => {
    const lea = await person('lea', 'gym');
    const { photo } = await addPhoto(deps, lea.account, 'gym', {
      bytes: Buffer.from('IMG:2000:1000'),
      source: 'console',
    });
    const scope = {
      projectId: lea.projectId,
      accountId: lea.account.id,
      sources: ['photos', 'library', 'generate'] as ('photos' | 'library' | 'generate')[],
    };
    const own = await takeImage(deps, scope, { id: `photo:${photo.id}`, mime: 'image/webp' });
    expect(own).toMatchObject({
      ok: true,
      image: { width: 1600, height: 800, mime: 'image/webp' },
      credit: { source: 'photos' },
    });
    const free = await takeImage(deps, scope, { id: 'library:a1', mime: 'image/jpeg' });
    expect(free).toMatchObject({
      ok: true,
      credit: { source: 'library', licenceCode: 'by', licence: 'CC BY 2.0' },
    });
    expect((await takeImage(deps, scope, { id: 'library:a2', mime: 'image/jpeg' })).ok).toBe(false);
    const max = await person('max', 'other');
    const stolen = await takeImage(
      deps,
      { ...scope, projectId: max.projectId, accountId: max.account.id },
      { id: `photo:${photo.id}`, mime: 'image/jpeg' },
    );
    expect(stolen).toEqual({ ok: false, text: 'This photo is no longer in the project.' });
    expect((await takeImage(deps, scope, { id: 'nope', mime: 'image/jpeg' })).ok).toBe(false);
  });

  it('generates within the daily limit of the project, then says so in one sentence (C6)', async () => {
    const kim = await person('kim', 'studio');
    const scope = {
      projectId: kim.projectId,
      accountId: kim.account.id,
      sources: ['generate'] as ('photos' | 'library' | 'generate')[],
    };
    const made = await generateImage(deps, scope, {
      prompt: 'A calm yoga studio, morning light',
      mime: 'image/jpeg',
    });
    expect(made).toMatchObject({
      ok: true,
      image: { width: 1024 },
      credit: { source: 'generate', model: 'Test model' },
    });
    expect((await generateImage(deps, scope, { prompt: 'short', mime: 'image/jpeg' })).ok).toBe(
      false,
    );
    expect(
      (
        await generateImage(
          deps,
          { ...scope, sources: ['photos'] },
          { prompt: 'A calm yoga studio', mime: 'image/jpeg' },
        )
      ).ok,
    ).toBe(false);
    for (let i = 0; i < GENERATE_PER_DAY; i += 1)
      await recordImageUse(db, scope, { source: 'generate', path: `public/g${i}.jpg` });
    const over = await generateImage(deps, scope, {
      prompt: 'A calm yoga studio, morning light',
      mime: 'image/jpeg',
    });
    expect(over).toEqual({
      ok: false,
      text: `This project has generated ${GENERATE_PER_DAY} images in the last day: use the person's photos or the free library, or keep a placeholder.`,
    });
  });
});
