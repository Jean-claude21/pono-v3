import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import type { ProjectsResponse, WaitingResponse } from '@pono/contracts';
import { decisionsOf } from '@/inbox/waiting.ts';

export interface MenuProject {
  slug: string;
  name: string;
  /** What waits for the person in it. */
  waits: number;
  state: ProjectsResponse['projects'][number]['state'];
}

/** The projects of the menu and what waits in each, read with every page; empty when unavailable. */
export const loadMenu = createServerFn({ method: 'GET' }).handler(
  async (): Promise<MenuProject[]> => {
    const headers = { cookie: getRequestHeader('cookie') ?? '' };
    const read = async <T>(path: string): Promise<T | null> => {
      const response = await fetch(
        `${process.env.PONO_API_URL ?? 'http://127.0.0.1:8787'}${path}`,
        {
          headers,
        },
      ).catch(() => null);
      return response?.ok ? ((await response.json()) as T) : null;
    };
    const [projects, waiting] = await Promise.all([
      read<ProjectsResponse>('/v1/projects'),
      read<WaitingResponse>('/v1/me/waiting'),
    ]);
    const decisions = decisionsOf(waiting?.items ?? []);
    return (projects?.projects ?? []).map(({ slug, name, state }) => ({
      slug,
      name,
      state,
      waits: decisions.filter((d) => d.project.slug === slug).length,
    }));
  },
);
