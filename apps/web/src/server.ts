import { AsyncLocalStorage } from 'node:async_hooks';
import handler from '@tanstack/react-start/server-entry';
import { paraglideMiddleware } from './paraglide/server.js';
import { relay } from './relay.ts';
import { serveZone, zoneOf } from './shell/zone.ts';

const zones = new AsyncLocalStorage<string | undefined>();
serveZone(() => zones.getStore());

/** Where the API listens; the console is its only public door (same origin, same cookies). */
const API = process.env.PONO_API_URL ?? 'http://127.0.0.1:8787';
// The assistant's doors too (spec 011): OAuth, its metadata and the MCP server; and the code host's
// signed webhooks (spec 018: a red CI must reach the API through the public address).
const RELAYED = /^\/(auth|v1|relay|oauth|mcp|webhooks|\.well-known)(\/|$)/;

export default {
  fetch(request: Request): Promise<Response> {
    if (RELAYED.test(new URL(request.url).pathname)) return relay(API, request);
    // The language and the time zone are resolved before rendering, so server-rendered text matches them.
    return zones.run(zoneOf(request.headers.get('cookie')), () =>
      paraglideMiddleware(request, () => handler.fetch(request)),
    );
  },
};
