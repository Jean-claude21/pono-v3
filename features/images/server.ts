import { Hono } from 'hono';
import type { PhotosResponse, ProjectPhoto } from '@pono/contracts';
import { requireSession, sameOrigin, type AccountEnv } from '@pono/accounts';
import { AppError } from '@pono/platform';
import {
  addPhoto,
  describePhoto,
  listPhotos,
  photoFile,
  removePhoto,
  type ImagesDeps,
} from './application.ts';
import { PHOTO_MAX_BYTES } from './domain.ts';

export interface ImagesRoutesOptions {
  deps: ImagesDeps;
  publicUrl: string;
}

/** The console's photos of a project (spec 018b): sent as files, described, removed. */
export function imagesRoutes({ deps, publicUrl }: ImagesRoutesOptions): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  app.use(
    '/v1/projects/:slug/photos',
    sameOrigin(publicUrl),
    requireSession(deps.db, { terms: true }),
  );
  app.use(
    '/v1/projects/:slug/photos/*',
    sameOrigin(publicUrl),
    requireSession(deps.db, { terms: true }),
  );

  app.get('/v1/projects/:slug/photos', async (c) =>
    c.json<PhotosResponse>(await listPhotos(deps, c.get('account'), c.req.param('slug'))),
  );

  // One photo per request, as base64 in JSON (the same-origin guard of the API takes JSON only).
  app.post('/v1/projects/:slug/photos', async (c) => {
    const length = Number(c.req.header('content-length') ?? 0);
    if (length > Math.ceil(PHOTO_MAX_BYTES * 1.4) + 2048) throw new AppError('too_large', 413);
    const body = (await c.req.json().catch(() => ({}))) as {
      data?: unknown;
      description?: unknown;
    };
    if (typeof body.data !== 'string' || !body.data) throw new AppError('not_an_image', 422);
    const added = await addPhoto(deps, c.get('account'), c.req.param('slug'), {
      bytes: Buffer.from(body.data, 'base64'),
      description: typeof body.description === 'string' ? body.description : '',
      source: 'console',
    });
    return c.json<ProjectPhoto>(added.photo, 201);
  });

  app.patch('/v1/projects/:slug/photos/:id', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { description?: unknown };
    const description = typeof body.description === 'string' ? body.description : '';
    return c.json<ProjectPhoto>(
      await describePhoto(
        deps,
        c.get('account'),
        c.req.param('slug'),
        c.req.param('id'),
        description,
      ),
    );
  });

  app.delete('/v1/projects/:slug/photos/:id', async (c) => {
    await removePhoto(deps, c.get('account'), c.req.param('slug'), c.req.param('id'));
    return c.body(null, 204);
  });

  app.get('/v1/projects/:slug/photos/:id/:size', async (c) => {
    const size = c.req.param('size') === 'full' ? 'full' : 'preview';
    const file = await photoFile(
      deps,
      c.get('account'),
      c.req.param('slug'),
      c.req.param('id'),
      size,
    );
    return c.body(new Uint8Array(file.bytes), 200, {
      'content-type': file.mime,
      'cache-control': 'private, max-age=86400',
    });
  });

  return app;
}
