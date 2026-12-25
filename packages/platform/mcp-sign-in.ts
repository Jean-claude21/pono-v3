import { createHash, randomBytes } from 'node:crypto';

/**
 * Signing in at an MCP server that takes no key (spec 048b): the person says yes on the server's own
 * page. Discovery (RFC 9728, RFC 8414), Pono registered by itself (RFC 7591), a code with PKCE, a
 * token for this server only (RFC 8707). `fetch` must refuse private addresses and redirects.
 */
type Fetch = (input: string, init?: RequestInit) => Promise<Response>;
type Json = Record<string, unknown>;

export type SignInFailure =
  /** The server offers no page Pono can use. */
  | 'sign_in_unavailable'
  /** The person said no, or what came back is not what was asked. */
  | 'sign_in_refused'
  /** The access was ended there: only the person can open it again. */
  | 'sign_in_ended'
  | 'unreachable';
const failure = (code: SignInFailure, detail: string) =>
  Object.assign(new Error(`mcp sign-in: ${detail}`), { code });

/** Where and as whom Pono asks for tokens. */
interface Door {
  issuer: string;
  token: string;
  revoke: string | null;
  client: string;
  secret: string | null;
  /** How the secret travels, when there is one. */
  basic: boolean;
  /** The server the tokens are for. */
  resource: string;
}
export interface SignInAsked {
  door: Door;
  verifier: string;
  redirect: string;
}
/** What is sealed in the place of a key. */
export interface SignedIn {
  door: Door;
  access: string;
  refresh: string | null;
  /** In milliseconds; null when the server does not say. */
  endsAt: number | null;
}

const text = (value: unknown) => (typeof value === 'string' && value ? value : null);
const list = (value: unknown) =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : null;
const secure = (value: unknown) => {
  const url = text(value);
  return url && URL.canParse(url) && new URL(url).protocol === 'https:' ? url : null;
};
const passOn = (error: unknown): never => {
  if ((error as { code?: unknown } | null)?.code === 'address_refused') throw error;
  throw failure('unreachable', 'no answer');
};

async function read(http: Fetch, url: string): Promise<Json | null> {
  const response = await http(url, {
    redirect: 'manual',
    headers: { accept: 'application/json' },
  }).catch(passOn);
  if (!response.ok) return null;
  const said: unknown = await response.json().catch(() => null);
  return said && typeof said === 'object' && !Array.isArray(said) ? (said as Json) : null;
}
async function first<T>(urls: string[], ask: (url: string) => Promise<T | null>) {
  for (const url of urls) {
    const found = await ask(url);
    if (found) return found;
  }
  return null;
}
/** `/.well-known/<name>` goes between the host and the path. */
const known = (name: string, url: string) => {
  const { origin, pathname } = new URL(url);
  const path = pathname.replace(/\/+$/, '');
  return path ? [`${origin}/.well-known/${name}${path}`] : [];
};

/** The server's own words on where to sign in, or where they are kept by custom. */
async function discover(http: Fetch, address: string) {
  const asked = await http(address, {
    method: 'POST',
    redirect: 'manual',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
  }).catch(passOn);
  const says = asked.headers.get('www-authenticate') ?? '';
  const named = (name: string) => new RegExp(`\\b${name}="([^"]+)"`).exec(says)?.[1] ?? null;
  const { origin } = new URL(address);
  const pointed = secure(named('resource_metadata'));
  const resource = await first(
    [
      ...(pointed ? [pointed] : []),
      ...known('oauth-protected-resource', address),
      `${origin}/.well-known/oauth-protected-resource`,
    ],
    (url) => read(http, url),
  );
  // Someone else's description would send the token elsewhere.
  const claimed = resource ? secure(resource.resource) : null;
  if (resource && (!claimed || new URL(claimed).origin !== origin))
    throw failure('sign_in_unavailable', 'described for another server');
  const issuer = secure(list(resource?.authorization_servers)?.[0]) ?? origin;
  const root = new URL(issuer).origin;
  const issued = await first(
    [
      ...known('oauth-authorization-server', issuer),
      `${root}/.well-known/oauth-authorization-server`,
      ...known('openid-configuration', issuer),
      `${issuer.replace(/\/+$/, '')}/.well-known/openid-configuration`,
    ],
    async (url) => {
      const said = await read(http, url);
      const same = text(said?.issuer)?.replace(/\/+$/, '') === issuer.replace(/\/+$/, '');
      return said && same ? said : null;
    },
  );
  if (!issued) throw failure('sign_in_unavailable', 'no sign-in described');
  return {
    issued,
    resource: claimed ?? address,
    scope: named('scope') ?? list(resource?.scopes_supported)?.join(' ') ?? null,
  };
}

/** Registers Pono there and prepares the page the person goes to. */
export async function askSignIn(input: {
  fetch: Fetch;
  address: string;
  redirect: string;
  state: string;
  name: string;
}): Promise<{ url: string; asked: SignInAsked }> {
  const { fetch: http, redirect } = input;
  const { issued, resource, scope } = await discover(http, input.address);
  const authorize = secure(issued.authorization_endpoint);
  const token = secure(issued.token_endpoint);
  const register = secure(issued.registration_endpoint);
  if (!authorize || !token || !register)
    throw failure('sign_in_unavailable', 'no registration by itself');
  if (!list(issued.code_challenge_methods_supported)?.includes('S256'))
    throw failure('sign_in_unavailable', 'no S256');
  const ways = list(issued.token_endpoint_auth_methods_supported);
  const way =
    ['none', 'client_secret_post', 'client_secret_basic'].find((w) => ways?.includes(w)) ?? 'none';
  const response = await http(register, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      client_name: input.name,
      redirect_uris: [redirect],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: way,
      ...(scope ? { scope } : {}),
    }),
  }).catch(passOn);
  const made = (await response.json().catch(() => null)) as Json | null;
  const client = text(made?.client_id);
  if (!response.ok || !client) throw failure('sign_in_unavailable', 'registration refused');
  const verifier = randomBytes(48).toString('base64url');
  const url = new URL(authorize);
  for (const [name, value] of Object.entries({
    response_type: 'code',
    client_id: client,
    redirect_uri: redirect,
    state: input.state,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    resource,
    ...(scope ? { scope } : {}),
  }))
    url.searchParams.set(name, value);
  return {
    url: url.href,
    asked: {
      verifier,
      redirect,
      door: {
        issuer: text(issued.issuer)!,
        token,
        revoke: secure(issued.revocation_endpoint),
        client,
        secret: text(made?.client_secret),
        basic: (text(made?.token_endpoint_auth_method) ?? way) === 'client_secret_basic',
        resource,
      },
    },
  };
}

function post(http: Fetch, url: string, door: Door, form: Record<string, string>) {
  const { client, secret, basic } = door;
  const coded = (value: string) => encodeURIComponent(value);
  return http(url, {
    method: 'POST',
    redirect: 'manual',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      accept: 'application/json',
      ...(secret && basic
        ? {
            authorization: `Basic ${Buffer.from(`${coded(client)}:${coded(secret)}`).toString('base64')}`,
          }
        : {}),
    },
    body: new URLSearchParams({
      ...form,
      ...(secret && basic
        ? {}
        : { client_id: client, ...(secret ? { client_secret: secret } : {}) }),
    }).toString(),
  }).catch(passOn);
}

async function tokens(
  http: Fetch,
  door: Door,
  form: Record<string, string>,
  before: string | null,
): Promise<SignedIn> {
  const response = await post(http, door.token, door, { ...form, resource: door.resource });
  const said = (await response.json().catch(() => null)) as Json | null;
  const access = text(said?.access_token);
  if (response.ok && access) {
    const lasts = Number(said?.expires_in);
    return {
      door,
      access,
      // A server that gives no new one keeps the former.
      refresh: text(said?.refresh_token) ?? before,
      endsAt: Number.isFinite(lasts) && lasts > 0 ? Date.now() + lasts * 1000 : null,
    };
  }
  if (response.status >= 500 || response.status === 429 || response.ok)
    throw failure('unreachable', String(response.status));
  throw failure('sign_in_ended', text(said?.error) ?? String(response.status));
}

/** The person came back with a code: it is exchanged once. `iss` says who answered, when it is given. */
export async function finishSignIn(input: {
  fetch: Fetch;
  asked: SignInAsked;
  code: string;
  iss: string | null;
}): Promise<SignedIn> {
  const { door, redirect, verifier } = input.asked;
  if (input.iss !== null && input.iss !== door.issuer)
    throw failure('sign_in_refused', 'another issuer');
  return tokens(
    input.fetch,
    door,
    {
      grant_type: 'authorization_code',
      code: input.code,
      redirect_uri: redirect,
      code_verifier: verifier,
    },
    null,
  ).catch((error: { code?: unknown }) => {
    throw error.code === 'sign_in_ended' ? failure('sign_in_refused', 'code refused') : error;
  });
}

export async function renewSignIn(http: Fetch, signed: SignedIn): Promise<SignedIn> {
  if (!signed.refresh) throw failure('sign_in_ended', 'cannot be renewed');
  return tokens(
    http,
    signed.door,
    { grant_type: 'refresh_token', refresh_token: signed.refresh },
    signed.refresh,
  );
}

/** Asks the server to forget the access; one that cannot, or does not answer, ends it in its time. */
export async function endSignIn(http: Fetch, { door, refresh, access }: SignedIn): Promise<void> {
  if (door.revoke)
    await post(http, door.revoke, door, { token: refresh ?? access }).catch(() => null);
}
