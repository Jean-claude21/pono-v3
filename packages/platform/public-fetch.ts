import { lookup } from 'node:dns';
import { request } from 'node:https';
import { isIP, type LookupFunction } from 'node:net';

/** Whether an address is private, local or reserved: never reached for a person. */
export function privateAddress(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const [a = 0, b = 0] = ip.split('.').map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  if (v === 6) {
    const s = ip.toLowerCase();
    if (s.startsWith('::ffff:')) return privateAddress(s.slice(7));
    return (
      s === '::' ||
      s === '::1' ||
      s.startsWith('64:ff9b:') ||
      /^f[cd]/.test(s) ||
      /^fe[89ab]/.test(s) ||
      s.startsWith('ff')
    );
  }
  return true;
}

const refused = () => Object.assign(new Error('address refused'), { code: 'address_refused' });

/** Resolves a name for the connection itself, so that what was checked is what is reached. */
const publicLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, '', 0);
    if (!addresses.length || addresses.some((a) => privateAddress(a.address)))
      return callback(refused(), '', 0);
    if ((options as { all?: boolean }).all)
      return (callback as unknown as (e: null, all: typeof addresses) => void)(null, addresses);
    callback(null, addresses[0]!.address, addresses[0]!.family);
  });
};

const MAX_BYTES = 2_000_000;
const TIMEOUT_MS = 15_000;
/** The only headers of an answer that are read. */
const KEPT = ['content-type', 'mcp-session-id', 'www-authenticate'];

/**
 * A call to a server the person named (spec 038d), with their key in its headers: `https` only, never
 * a private address (checked at the connection, so a name cannot change in between), never a
 * redirect (the key would follow it; `redirect: 'manual'` gives the answer itself, not followed), 2 MB
 * and 15 s at most.
 */
export async function publicFetch(address: string, init: RequestInit = {}): Promise<Response> {
  const url = new URL(address);
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (url.protocol !== 'https:' || url.username || url.password) throw refused();
  if (isIP(host) && privateAddress(host)) throw refused();
  return new Promise((resolve, reject) => {
    const call = request(
      url,
      {
        method: init.method ?? 'GET',
        headers: Object.fromEntries(new Headers(init.headers)),
        lookup: publicLookup,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
      (answer) => {
        const status = answer.statusCode ?? 502;
        if (status >= 300 && status < 400 && init.redirect !== 'manual') {
          answer.destroy();
          return reject(refused());
        }
        const chunks: Buffer[] = [];
        let size = 0;
        answer.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_BYTES) answer.destroy(new Error('answer too large'));
          else chunks.push(chunk);
        });
        answer.on('error', reject);
        answer.on('end', () =>
          resolve(
            new Response([204, 205, 304].includes(status) ? null : Buffer.concat(chunks), {
              status,
              headers: Object.fromEntries(
                KEPT.flatMap((name) => {
                  const value = answer.headers[name];
                  return value ? [[name, String(value)]] : [];
                }),
              ),
            }),
          ),
        );
      },
    );
    call.on('error', reject);
    if (typeof init.body === 'string') call.write(init.body);
    call.end();
  });
}
