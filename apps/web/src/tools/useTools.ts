import { useCallback, useEffect, useState } from 'react';
import type { ToolsResponse } from '@pono/contracts';
import { sendJson } from '@/account/viewer.ts';

/** The person's accounts at outside tools; `failed` when they cannot be read. */
export function useTools() {
  const [tools, setTools] = useState<ToolsResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    const response = await fetch('/v1/tools', { credentials: 'same-origin' }).catch(() => null);
    setFailed(!response?.ok);
    if (response?.ok) setTools((await response.json()) as ToolsResponse);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return { tools, failed, load };
}

/** The page where the person signs in at a server that takes no key (048b), or why there is none. */
export async function signInPage(
  body: { kind: string; address: string; label: string } | { tool: string },
): Promise<{ url: string; site: string } | { problem: string }> {
  const response = await sendJson('POST', '/v1/tools/sign-in', body).catch(() => null);
  const said = (await response?.json().catch(() => null)) as {
    url?: string;
    site?: string;
    error?: { code?: string };
  } | null;
  return response?.ok && said?.url && said.site
    ? { url: said.url, site: said.site }
    : { problem: said?.error?.code ?? 'failed' };
}

/** Sends a change; `null` when it worked, else the code of the problem. */
export async function send(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown) {
  const response = await sendJson(method, path, body).catch(() => null);
  if (response?.ok) return null;
  const said = (await response?.json().catch(() => null)) as { error?: { code?: string } } | null;
  return said?.error?.code ?? 'failed';
}
