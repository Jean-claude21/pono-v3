export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/** The public directory skills.sh: implements the library's SkillDirectory. */
export function publicSkillDirectory(options: { fetch?: Fetch } = {}) {
  const http = options.fetch ?? ((input, init) => fetch(input, init));
  return {
    async search(words: string) {
      const url = new URL('https://skills.sh/api/search');
      url.searchParams.set('q', words);
      url.searchParams.set('limit', '12');
      const response = await http(url.toString(), { signal: AbortSignal.timeout(10_000) });
      if (!response.ok) throw new Error(`skills directory: ${response.status}`);
      const { skills = [] } = (await response.json()) as {
        skills?: { source?: string; skillId?: string; installs?: number }[];
      };
      // Some entries live outside the code host: only `owner/name` can be read.
      return skills.flatMap((s) =>
        s.skillId && /^[\w.-]+\/[\w.-]+$/.test(s.source ?? '')
          ? [{ repository: s.source!, skill: s.skillId, installs: s.installs ?? 0 }]
          : [],
      );
    },
  };
}
