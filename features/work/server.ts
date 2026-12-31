import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import type {
  IncludedResponse,
  PreviewResponse,
  SandboxResponse,
  ShotsResponse,
  WorkDetailResponse,
  WorkItemResponse,
  WorkListResponse,
  WorkResponse,
} from '@pono/contracts';
import { agentStatuses, recordQuota } from '@pono/keys';
import { requireSession, sameOrigin, type AccountEnv } from '@pono/accounts';
import { AppError, type Database } from '@pono/platform';
import { signInRoutes } from './sign-in-routes.ts';
import {
  authorizePass,
  authorizeTools,
  openSandbox,
  pauseSandbox,
  previewSandbox,
  sandboxOf,
  stopSandbox,
  type Sandbox,
  type WorkDeps,
} from './application.ts';
import { includes, trialLeft } from './included.ts';
import {
  IDLE_MINUTES,
  isModelPath,
  LIVE_STATES,
  networkAllowList,
  PACKAGE_REGISTRIES,
} from './domain.ts';
import {
  branchClosed,
  captureKeys,
  captureOf,
  askAtWork,
  proofOf,
  checksFailed,
  findImagesFor,
  generateImageFor,
  latestShots,
  lookAt,
  placeImageFor,
  requestSecretFor,
  shareProgress,
  cancelWork,
  continueWork,
  followWork,
  listWorks,
  previewSpec,
  refuseWorks,
  startWork,
  workItems,
  workOf,
  type Work,
  type WorkItem,
} from './works.ts';

export interface WorkRoutesOptions {
  db: Database;
  /** Absent when the sandbox host or the vault is not configured: actions answer `sandbox_unconfigured`. */
  deps: WorkDeps | undefined;
  publicUrl: string;
}

/** Before the sandbox exists, the list it will get is shown. */
const view = (sandbox: Sandbox, deps: WorkDeps): SandboxResponse => {
  const network = sandbox.network.length ? sandbox.network : networkAllowList(deps.relayUrl);
  const relay = new URL(deps.relayUrl).hostname.toLowerCase();
  const registries = new Set<string>(PACKAGE_REGISTRIES);
  const providers = new Set(deps.runtimes.flatMap((r) => [...(r.signIn?.network ?? [])]));
  const included = new Set(deps.runtimes.flatMap((r) => [...(r.included?.network ?? [])]));
  return {
    state: sandbox.state,
    failure: sandbox.failure,
    network,
    roles: Object.fromEntries(
      network.map((host) => [
        host,
        host === relay
          ? 'relay'
          : registries.has(host)
            ? 'registry'
            : providers.has(host)
              ? 'agent'
              : included.has(host)
                ? 'included'
                : 'database',
      ]),
    ),
    idleMinutes: IDLE_MINUTES,
  };
};

/** The project sheet's sandbox card. */
export function workRoutes({ db, deps, publicUrl }: WorkRoutesOptions): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  app.use(
    '/v1/projects/:slug/sandbox/*',
    sameOrigin(publicUrl),
    requireSession(db, { terms: true }),
  );
  app.use('/v1/projects/:slug/sandbox', sameOrigin(publicUrl), requireSession(db, { terms: true }));
  app.use('/v1/projects/:slug/works', sameOrigin(publicUrl), requireSession(db, { terms: true }));
  app.use('/v1/works/*', sameOrigin(publicUrl), requireSession(db, { terms: true }));
  app.use('/v1/me/shots', sameOrigin(publicUrl), requireSession(db, { terms: true }));
  app.use('/v1/me/included', sameOrigin(publicUrl), requireSession(db, { terms: true }));
  const ready = (): WorkDeps => {
    if (!deps) throw new AppError('sandbox_unconfigured', 503);
    return deps;
  };

  app.get('/v1/projects/:slug/sandbox', async (c) =>
    c.json<SandboxResponse>(
      view(await sandboxOf(ready(), c.get('account'), c.req.param('slug')), ready()),
    ),
  );
  app.post('/v1/projects/:slug/sandbox/open', async (c) =>
    c.json<SandboxResponse>(
      view(await openSandbox(ready(), c.get('account'), c.req.param('slug')), ready()),
    ),
  );
  app.post('/v1/projects/:slug/sandbox/pause', async (c) =>
    c.json<SandboxResponse>(
      view(await pauseSandbox(ready(), c.get('account'), c.req.param('slug')), ready()),
    ),
  );
  app.post('/v1/projects/:slug/sandbox/stop', async (c) =>
    c.json<SandboxResponse>(
      view(await stopSandbox(ready(), c.get('account'), c.req.param('slug')), ready()),
    ),
  );
  signInRoutes(app, ready);
  app.post('/v1/projects/:slug/sandbox/preview', async (c) => {
    const input = (await c.req.json().catch(() => null)) as { spec?: unknown } | null;
    const [person, slug] = [c.get('account'), c.req.param('slug')];
    const link =
      typeof input?.spec === 'string'
        ? await previewSpec(ready(), person, slug, input.spec)
        : await previewSandbox(ready(), person, slug);
    return c.json<PreviewResponse>({ url: link.url, expiresAt: link.expiresAt.toISOString() });
  });

  app.post('/v1/projects/:slug/works', async (c) => {
    const input: unknown = await c.req.json().catch(() => null);
    const work = await startWork(ready(), c.get('account'), c.req.param('slug'), input);
    return c.json<WorkResponse>(workView(work), 202);
  });
  app.get('/v1/projects/:slug/works', async (c) => {
    const person = c.get('account');
    const works = await listWorks({ db }, person, c.req.param('slug'));
    const run = new Set((deps?.runtimes ?? []).map((r) => r.agent));
    const agents = (await agentStatuses(db, person.id))
      .filter((s) => s.connectedAt !== null && run.has(s.agent))
      .map((s) => s.agent);
    return c.json<WorkListResponse>({ works: works.map(workView), agents });
  });
  app.get('/v1/works/:id', async (c) => {
    const person = c.get('account');
    const work = await workOf({ db }, person, c.req.param('id'));
    const items = await workItems({ db }, person, work.id);
    return c.json<WorkDetailResponse>({
      work: workView(work),
      items: items.map(itemView),
      captures: await captureKeys(db, work.id),
    });
  });
  // What is left of the included agent's trial, never as an amount (spec 064).
  app.get('/v1/me/included', async (c) =>
    c.json<IncludedResponse>(
      deps && includes(deps)
        ? { available: true, leftPercent: await trialLeft(deps, c.get('account').id) }
        : { available: false, leftPercent: 0 },
    ),
  );
  app.get('/v1/me/shots', async (c) => {
    const shots = await latestShots(db, c.get('account'));
    return c.json<ShotsResponse>({
      shots: shots.map((s) => ({ ...s, at: s.at.toISOString() })),
    });
  });
  // A capture of a step (spec 010): only for the work's own account.
  app.get('/v1/works/:id/captures/:key', async (c) => {
    const shot = await captureOf(db, c.get('account'), c.req.param('id'), c.req.param('key'));
    return new Response(new Uint8Array(shot.bytes), {
      headers: { 'content-type': shot.mime, 'cache-control': 'private, max-age=86400' },
    });
  });
  // A capture the verifier's verdict rests on (spec 038c): only for the spec's own account.
  app.get('/v1/works/:id/proofs/:n', async (c) => {
    const shot = await proofOf(db, c.get('account'), c.req.param('id'), Number(c.req.param('n')));
    return new Response(new Uint8Array(shot.bytes), {
      headers: { 'content-type': shot.mime, 'cache-control': 'private, max-age=86400' },
    });
  });
  app.post('/v1/works/:id/continue', async (c) => {
    const input: unknown = await c.req.json().catch(() => null);
    const work = await continueWork(ready(), c.get('account'), c.req.param('id'), input);
    return c.json<WorkResponse>(workView(work), 202);
  });
  app.post('/v1/works/:id/cancel', async (c) =>
    c.json<WorkResponse>(workView(await cancelWork(ready(), c.get('account'), c.req.param('id')))),
  );
  // Live feed: the lines kept so far once, then each new line and each change of state.
  app.get('/v1/works/:id/stream', async (c) => {
    const person = c.get('account');
    const work = await workOf({ db }, person, c.req.param('id'));
    return streamSSE(c, async (stream) => {
      const queue: { event: string; data: string }[] = [];
      let wake: (() => void) | null = null;
      const push = (event: string, data: unknown) => {
        queue.push({ event, data: JSON.stringify(data) });
        wake?.();
      };
      const stop = followWork(work.id, (event) => {
        if (event.item) push('item', itemView(event.item));
        if (event.work) push('work', workView(event.work));
        if (event.capture) push('capture', { key: event.capture });
      });
      let last = 0;
      for (const item of await workItems({ db }, person, work.id)) {
        last = item.seq;
        await stream.writeSSE({ event: 'item', data: JSON.stringify(itemView(item)) });
      }
      const now = await workOf({ db }, person, work.id);
      await stream.writeSSE({ event: 'work', data: JSON.stringify(workView(now)) });
      let open = LIVE_STATES.includes(now.state);
      stream.onAbort(() => {
        open = false;
        wake?.();
      });
      while (open) {
        if (!queue.length) {
          await new Promise<void>((resolve) => {
            wake = resolve;
            setTimeout(resolve, 15_000);
          });
          wake = null;
        }
        if (!queue.length) {
          await stream.writeSSE({ event: 'ping', data: '{}' });
          continue;
        }
        const next = queue.shift()!;
        if (next.event === 'item' && (JSON.parse(next.data) as { seq: number }).seq <= last)
          continue;
        await stream.writeSSE(next);
        if (next.event === 'work')
          open = LIVE_STATES.includes((JSON.parse(next.data) as WorkResponse).state);
      }
      stop();
    });
  });
  return app;
}

const workView = (work: Work): WorkResponse => ({
  ...work,
  delivery: work.delivery,
  resetsAt: work.resetsAt?.toISOString() ?? null,
  createdAt: work.createdAt.toISOString(),
  endedAt: work.endedAt?.toISOString() ?? null,
});

const itemView = (item: WorkItem): WorkItemResponse => ({
  seq: item.seq,
  at: item.at.toISOString(),
  item: item.item,
});

/** The one tool Pono gives the agent (spec 010). */
const SHARE_PROGRESS_TOOL = {
  name: 'share_progress',
  description:
    'Show your progress to the person: Pono starts the application again from your folder, photographs it and shows it with your sentence. Call it after each meaningful step.',
  inputSchema: {
    type: 'object',
    properties: {
      message: {
        type: 'string',
        description:
          'One sentence for the person, in the language of the request: what is now visible or working.',
      },
    },
    required: ['message'],
  },
};

/** Pono's look tool for the agent (spec 018): the agent sees its own application. */
const LOOK_TOOL = {
  name: 'look',
  description:
    'See your application as the person will: Pono photographs one page (from your folder, as the project starts it) and gives you the image. Use it on each page you changed, desktop and phone, before you finish.',
  inputSchema: {
    type: 'object',
    properties: {
      path: { type: 'string', description: 'The page, such as / or /about (default /).' },
      device: { type: 'string', enum: ['desktop', 'phone'], description: 'Default desktop.' },
    },
  },
};

/** The images tools for the agent (spec 018b): Pono fetches; the sandbox downloads nothing. */
const IMAGE_TOOLS = [
  {
    name: 'find_images',
    description:
      "Find images for the site: source « photos » gives the person's own photos for this project, « library » searches free photos (CC0, public domain, CC BY). You get small previews and ids; then call place_image.",
    inputSchema: {
      type: 'object',
      properties: {
        source: { type: 'string', enum: ['photos', 'library'] },
        query: {
          type: 'string',
          description:
            'What the image shows, in a few English words (library), or a hint (photos).',
        },
        count: { type: 'number', description: 'How many candidates, 1 to 6 (default 4).' },
      },
      required: ['source', 'query'],
    },
  },
  {
    name: 'place_image',
    description:
      'Put an image found with find_images into the repository at a path (reduced for the web, credit written in CREDITS.md). Commit it with your change.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'The id given by find_images.' },
        path: {
          type: 'string',
          description:
            'Inside the repository, ending in .jpg, .webp or .png (such as public/images/hero.jpg).',
        },
      },
      required: ['id', 'path'],
    },
  },
  {
    name: 'generate_image',
    description:
      'Make an image from a description when no photo fits, and put it into the repository at a path (credit written in CREDITS.md). Describe a photograph; never ask for text, letters or logos in it.',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: {
          type: 'string',
          description: 'One or two sentences: subject, setting, light, style.',
        },
        path: {
          type: 'string',
          description: 'Inside the repository, ending in .jpg, .webp or .png.',
        },
        shape: { type: 'string', enum: ['landscape', 'portrait', 'square'] },
      },
      required: ['prompt', 'path'],
    },
  },
];

/** The secrets tool for the agent (spec 021): asks the person; the value never comes through it. */
const REQUEST_SECRET_TOOL = {
  name: 'request_secret',
  description:
    "Ask the person for a secret the application needs (an API key of an e-mail or payment service, for instance). They give it in Pono's console; it then reaches your environment and ~/pono/app.env. Never ask for it in a message, never write a value anywhere.",
  inputSchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        description: 'The environment variable, upper-case (such as MAIL_API_KEY).',
      },
      reason: {
        type: 'string',
        description:
          'One sentence for the person, in the language of the request: what it is for and where to find it.',
      },
      service: {
        type: 'string',
        description:
          'The host the application calls with it (such as api.example.com): opened in the sandbox.',
      },
    },
    required: ['name', 'reason'],
  },
};

const REFUSED = { error: { code: 'agent_disconnected' } };

/**
 * The model relay (proof E3): the agent in the sandbox holds a pass, never the person's token.
 * Only model-call paths are relayed. Nothing of a request (headers, body) is ever logged.
 */
export function relayRoutes({ deps }: { deps: WorkDeps | undefined }): Hono {
  const app = new Hono();
  // Pono's tools for the agent (spec 010): a small MCP server, behind the same pass as the relay.
  app.post('/relay/mcp', async (c) => {
    const pass = (c.req.header('authorization') ?? '').replace(/^Bearer\s+/i, '');
    const granted = deps ? await authorizeTools(deps, pass) : null;
    if (!granted) return c.json(REFUSED, 401);
    const msg = (await c.req.json().catch(() => null)) as {
      id?: number | string;
      method?: string;
      params?: {
        name?: string;
        arguments?: Record<string, unknown>;
        protocolVersion?: string;
      };
    } | null;
    if (!msg || msg.id === undefined) return c.body(null, 202);
    const answer = (result: unknown) => c.json({ jsonrpc: '2.0', id: msg.id, result });
    if (msg.method === 'initialize')
      return answer({
        protocolVersion: msg.params?.protocolVersion ?? '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'pono', version: '1' },
      });
    // A session that only reads has the readings of one server, and nothing else of Pono's.
    const ask = askAtWork(granted.projectId);
    if (ask && msg.method === 'tools/list')
      return answer({
        tools: ask.reads ? ((await deps?.outside?.list(granted.projectId, ask.reads)) ?? []) : [],
      });
    if (ask && msg.method === 'tools/call') {
      const name = String(msg.params?.name ?? '');
      const said =
        ask.reads && deps?.outside
          ? await deps.outside.call(granted.projectId, name, msg.params?.arguments ?? {}, ask.reads)
          : { text: 'This is not open to you here.', failed: true };
      return answer({ content: [{ type: 'text', text: said.text }], isError: said.failed });
    }
    if (msg.method === 'tools/list')
      return answer({
        tools: [
          SHARE_PROGRESS_TOOL,
          LOOK_TOOL,
          ...(deps?.images ? IMAGE_TOOLS : []),
          ...(deps?.secrets ? [REQUEST_SECRET_TOOL] : []),
          ...((await deps?.outside?.list(granted.projectId)) ?? []),
        ],
      });
    const args = msg.params?.arguments ?? {};
    if (msg.method === 'tools/call' && msg.params?.name === 'find_images') {
      const found = await findImagesFor(granted.projectId, args);
      return answer({
        content: [
          { type: 'text', text: found.text },
          ...found.images.map((image) => ({ type: 'image', ...image })),
        ],
      });
    }
    if (msg.method === 'tools/call' && msg.params?.name === 'place_image')
      return answer({
        content: [{ type: 'text', text: await placeImageFor(granted.projectId, args) }],
      });
    if (msg.method === 'tools/call' && msg.params?.name === 'request_secret')
      return answer({
        content: [{ type: 'text', text: await requestSecretFor(granted.projectId, args) }],
      });
    if (msg.method === 'tools/call' && msg.params?.name === 'generate_image')
      return answer({
        content: [{ type: 'text', text: await generateImageFor(granted.projectId, args) }],
      });
    if (msg.method === 'tools/call' && msg.params?.name === 'look') {
      const seen = await lookAt(granted.projectId, msg.params.arguments ?? {});
      return answer({
        content: [
          { type: 'text', text: seen.text },
          ...(seen.image ? [{ type: 'image', ...seen.image }] : []),
        ],
      });
    }
    if (msg.method === 'tools/call' && msg.params?.name === 'share_progress') {
      const message = String(msg.params.arguments?.message ?? '').trim();
      const text = message
        ? await shareProgress(granted.projectId, message)
        : 'Say in one sentence what the person can now see.';
      return answer({ content: [{ type: 'text', text }] });
    }
    // Any other name is for the tools the person linked: refused in a sentence when it is not one.
    if (msg.method === 'tools/call' && msg.params?.name && deps?.outside) {
      const said = await deps.outside.call(granted.projectId, msg.params.name, args);
      return answer({ content: [{ type: 'text', text: said.text }], isError: said.failed });
    }
    if (msg.method === 'ping') return answer({});
    return c.json({
      jsonrpc: '2.0',
      id: msg.id,
      error: { code: -32601, message: 'unknown method' },
    });
  });
  app.all('/relay/model/*', async (c) => {
    const url = new URL(c.req.url);
    const path = url.pathname.slice('/relay/model'.length);
    if (!deps || !path) return c.json(REFUSED, 401);
    const bearer = (c.req.header('authorization') ?? '').replace(/^Bearer\s+/i, '');
    const pass = bearer || (c.req.header('x-api-key') ?? '');
    const granted = await authorizePass(deps, pass);
    if (
      !granted ||
      !isModelPath(url.pathname.slice('/relay/model'.length), granted.runtime.modelPaths)
    )
      return c.json(REFUSED, 401);
    const body =
      c.req.method === 'GET' || c.req.method === 'HEAD' ? null : await c.req.arrayBuffer();
    const answer = await granted.runtime.forward({
      pathAndQuery: path + url.search,
      method: c.req.method,
      headers: c.req.raw.headers,
      body,
      connection: granted.connection,
    });
    // What the provider says of the subscription: kept for the person, and acted on for the work.
    for (const quota of granted.runtime.readQuota(answer.headers)) {
      void recordQuota(deps.db, granted.accountId, granted.agent, quota).catch(() => undefined);
    }
    const refusal = granted.runtime.refusal(answer.status, answer.headers);
    if (refusal) void refuseWorks(deps, granted, refusal).catch(() => undefined);
    return answer;
  });
  return app;
}

/**
 * The code host's webhooks (spec 008): signed deliveries only, never polling. A merged or closed
 * pull request removes its branch's database.
 */
export function codeHostRoutes({ deps }: { deps: WorkDeps | undefined }): Hono {
  const app = new Hono();
  app.post('/webhooks/code-host', async (c) => {
    const code = deps?.changes?.code;
    const body = await c.req.text();
    if (!deps || !code || !code.verifyWebhook(body, c.req.raw.headers)) {
      return c.json({ error: { code: 'invalid_signature' } }, 401);
    }
    const closed = code.closedPullRequest(body, c.req.raw.headers);
    if (closed) {
      await branchClosed(deps, closed);
      await deps.onPullRequestClosed?.(closed);
    }
    const red = code.failedChecks(body, c.req.raw.headers);
    if (red) await checksFailed(deps, red);
    // The shared branches have no spec of their own: whoever watches them is told (spec 028).
    const ended = code.endedChecks?.(body, c.req.raw.headers);
    if (ended) await deps.onBranchChecks?.(ended);
    // Issues and remarks (spec 049): whoever sorts them reads the delivery.
    await deps.onDelivery?.(body, c.req.raw.headers);
    return c.json({ ok: true });
  });
  return app;
}
