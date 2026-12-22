import type { Fetch } from './index.ts';

/** The largest repository read for a skill. */
const ARCHIVE_MAX = 40_000_000;

/** Public repositories read as a zip, without any token: implements the library's SkillSource. */
export function publicArchives(options: { fetch?: Fetch } = {}) {
  const http = options.fetch ?? ((input, init) => fetch(input, init));
  return {
    host: 'github.com',
    async archive(repository: string, ref: string | null): Promise<Uint8Array> {
      const response = await http(
        `https://codeload.github.com/${repository}/zip/${encodeURIComponent(ref ?? 'HEAD')}`,
        { signal: AbortSignal.timeout(30_000) },
      );
      if (!response.ok || !response.body)
        throw Object.assign(new Error(`archive: ${response.status}`), {
          code: 'skill_source_missing',
        });
      const parts: Uint8Array[] = [];
      let size = 0;
      for await (const part of response.body as unknown as AsyncIterable<Uint8Array>) {
        size += part.length;
        if (size > ARCHIVE_MAX)
          throw Object.assign(new Error('archive too large'), { code: 'skill_too_large' });
        parts.push(part);
      }
      return Buffer.concat(parts);
    },
  };
}
