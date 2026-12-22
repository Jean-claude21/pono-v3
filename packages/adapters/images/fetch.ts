import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { privateAddress } from '@pono/platform';

async function checkHost(url: URL): Promise<void> {
  if (url.protocol !== 'https:') throw new Error('address_refused');
  if (url.username || url.password) throw new Error('address_refused');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (!addresses.length || addresses.some((a) => privateAddress(a.address)))
    throw new Error('address_refused');
}

/**
 * Fetches at a public HTTPS address only: every redirect is checked again, the size is capped while
 * reading, and only images are accepted.
 */
export async function publicFetch(
  address: string,
  maxBytes: number,
  headers: Record<string, string> = {},
): Promise<Buffer> {
  let url = new URL(address);
  for (let hop = 0; hop < 4; hop += 1) {
    await checkHost(url);
    const response = await fetch(url, {
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(30_000),
    });
    if (response.status >= 300 && response.status < 400 && response.headers.get('location')) {
      url = new URL(response.headers.get('location')!, url);
      continue;
    }
    if (!response.ok || !response.body) throw new Error(`fetch: ${response.status}`);
    const type = response.headers.get('content-type') ?? '';
    if (!type.startsWith('image/')) throw new Error('not_an_image');
    if (Number(response.headers.get('content-length') ?? 0) > maxBytes)
      throw new Error('too_large');
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.length;
      if (size > maxBytes) throw new Error('too_large');
      chunks.push(Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }
  throw new Error('address_refused');
}

/** The fetch Pono uses for a photo a person points to. */
export function publicImageFetcher() {
  return { fetch: (url: string, maxBytes: number) => publicFetch(url, maxBytes) };
}
