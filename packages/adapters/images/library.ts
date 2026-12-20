import type { LibraryImage } from './types.ts';
import { publicFetch } from './fetch.ts';

const API = 'https://api.openverse.org/v1/images';
// Openverse asks clients to say who they are; no personal detail, only the product.
const HEADERS = { 'user-agent': 'Pono (image library client)', accept: 'application/json' };

interface Result {
  id: string;
  title?: string | null;
  creator?: string | null;
  license: string;
  license_version?: string | null;
  license_url?: string | null;
  foreign_landing_url?: string | null;
  url: string;
  width?: number | null;
  height?: number | null;
}

const toImage = (r: Result): LibraryImage => ({
  id: r.id,
  title: (r.title ?? '').trim().slice(0, 140) || 'Untitled',
  creator: r.creator?.trim().slice(0, 100) || null,
  licence: r.license,
  licenceVersion: r.license_version ?? null,
  licenceUrl: r.license_url ?? null,
  pageUrl: r.foreign_landing_url ?? null,
  width: r.width ?? 0,
  height: r.height ?? 0,
});

/**
 * Openverse (spec 018b): open-licence photos, searched without a key. Only CC0, the public domain
 * mark and CC BY are asked for; mature results are left out.
 */
export function openverseLibrary() {
  const full = new Map<string, string>();
  return {
    async search(query: string, count: number): Promise<LibraryImage[]> {
      const url = `${API}/?${new URLSearchParams({
        q: query,
        license: 'cc0,pdm,by',
        category: 'photograph',
        mature: 'false',
        page_size: String(Math.min(count, 10)),
      })}`;
      const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(15_000) });
      if (!response.ok) throw new Error(`library search: ${response.status}`);
      const body = (await response.json()) as { results?: Result[] };
      const results = body.results ?? [];
      for (const r of results) full.set(r.id, r.url);
      return results.map(toImage);
    },
    async fetch(
      id: string,
      size: 'full' | 'preview',
    ): Promise<{ image: LibraryImage; bytes: Buffer } | null> {
      if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
      const response = await fetch(`${API}/${id}/`, {
        headers: HEADERS,
        signal: AbortSignal.timeout(15_000),
      });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`library image: ${response.status}`);
      const result = (await response.json()) as Result;
      const bytes =
        size === 'preview'
          ? await publicFetch(`${API}/${id}/thumb/`, 5 * 1024 * 1024, HEADERS)
          : await publicFetch(result.url, 25 * 1024 * 1024, HEADERS);
      return { image: toImage(result), bytes };
    },
  };
}
