import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import type { MeResponse, ProvidersResponse } from '@pono/contracts';

const API = () => process.env.PONO_API_URL ?? 'http://127.0.0.1:8787';

/** The signed-in person, asked from the API with the browser's cookie; null when nobody is. */
export const getViewer = createServerFn({ method: 'GET' }).handler(
  async (): Promise<MeResponse | null> => {
    const cookie = getRequestHeader('cookie');
    if (!cookie?.includes('pono_session=')) return null;
    const response = await fetch(`${API()}/v1/me`, { headers: { cookie } });
    if (response.status === 401) return null;
    if (!response.ok) throw new Error(`me: ${response.status}`);
    return (await response.json()) as MeResponse;
  },
);

/** The identity providers this server offers, for the sign-in screen. */
export const getProviders = createServerFn({ method: 'GET' }).handler(
  async () => (await readDoor()).providers,
);

/** Whether anyone may sign in here, for the public page: closed when the server does not say. */
export const getDoorOpen = createServerFn({ method: 'GET' }).handler(
  async () => (await readDoor()).open,
);

async function readDoor(): Promise<ProvidersResponse> {
  const response = await fetch(`${API()}/auth/providers`);
  return response.ok
    ? ((await response.json()) as ProvidersResponse)
    : { providers: [], open: false };
}

/** A JSON call to the API from the browser, through the console's relay. */
export async function postJson(path: string, body: unknown = {}): Promise<Response> {
  return sendJson('POST', path, body);
}

/** Same-origin JSON request for the console's writes (the API refuses other origins). */
export async function sendJson(
  method: 'POST' | 'PUT' | 'DELETE',
  path: string,
  body: unknown = {},
): Promise<Response> {
  return fetch(path, {
    method,
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}
