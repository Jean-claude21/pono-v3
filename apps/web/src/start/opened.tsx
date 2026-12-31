import { useState } from 'react';
import { Icon } from '@pono/design';
import type { ProjectSheetResponse, StackResponse, ToolsResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { PROJECT_PROBLEM } from '@/projects/labels.ts';
import type { DatabaseChoice } from '@/tools/DatabaseField.tsx';

/** The same rule as the server (projects' slugFor): the preview never promises another name. */
export function preview(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');
}

/** Turns an API answer into the project page, or the code of the problem to show. */
export async function opened(response: Response | null): Promise<string> {
  if (!response) return 'network';
  if (response.ok) {
    const sheet = (await response.json()) as ProjectSheetResponse;
    window.location.href = `/projects/${sheet.project.slug}`;
    return '';
  }
  const body = (await response.json().catch(() => null)) as { error?: { code?: string } } | null;
  return body?.error?.code ?? 'host_failed';
}

export function Problem({ code, next }: { code: string; next: string }) {
  return (
    <p className="err" role="alert">
      <Icon name="i-alert" />
      <span>
        {code === 'network'
          ? m.error_network()
          : (PROJECT_PROBLEM[code] ?? PROJECT_PROBLEM.host_failed!)()}
        {code === 'reconnect_required' ? (
          <>
            {' '}
            <a href={`/auth/reconnect?next=${next}`}>{m.project_reconnect()}</a>
          </>
        ) : null}
      </span>
    </p>
  );
}

export interface Means {
  tools: ToolsResponse | null;
  stack: StackResponse['stack'] | null;
}

/** Where the databases go: the stack's account until the person says otherwise (spec 046). */
export function useDatabase(stack: Means['stack']) {
  const [said, setSaid] = useState<DatabaseChoice | null | undefined>(undefined);
  const line = stack?.find((s) => s.category === 'database');
  const own = line?.tool && line.place ? { tool: line.tool, place: line.place } : null;
  return [said === undefined ? own : said, setSaid] as const;
}
