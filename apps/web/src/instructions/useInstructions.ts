import { useCallback, useEffect, useState } from 'react';
import type { InstructionsResponse, InstructionView } from '@pono/contracts';
import { sendJson } from '@/account/viewer.ts';

type Said = { view: InstructionView } | { problem: string };

export interface Instructions {
  list: InstructionsResponse['instructions'] | null;
  failed: boolean;
  /** Says a sentence, or says one again with other words; `keep` holds to it. */
  say: (said: string, locale: 'fr' | 'en', id?: string) => Promise<Said>;
  keep: (id: string, body: { answer: number | null; level: string }) => Promise<Said>;
  act: (method: 'POST' | 'DELETE', path: string) => Promise<string | null>;
}

/** The sentences of a project, read again when the project moves (spec 073). */
export function useInstructions(slug: string, on: boolean, moved: unknown): Instructions {
  const [list, setList] = useState<InstructionsResponse['instructions'] | null>(null);
  const [failed, setFailed] = useState(false);
  const base = `/v1/projects/${slug}/instructions`;
  const load = useCallback(async () => {
    const response = await fetch(base, { credentials: 'same-origin' }).catch(() => null);
    setFailed(!response?.ok);
    if (response?.ok) setList(((await response.json()) as InstructionsResponse).instructions);
  }, [base]);
  useEffect(() => {
    if (on) void load();
  }, [on, load, moved]);

  async function send(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown) {
    const response = await sendJson(method, `${base}${path}`, body).catch(() => null);
    const said = (await response?.json().catch(() => null)) as
      (InstructionView & { error?: { code?: string } }) | null;
    await load();
    return { ok: response?.ok ?? false, said };
  }
  const answered = async (sent: ReturnType<typeof send>): Promise<Said> => {
    const { ok, said } = await sent;
    return ok && said ? { view: said } : { problem: said?.error?.code ?? 'failed' };
  };
  return {
    list,
    failed,
    say: (said, locale, id) =>
      answered(send(id ? 'PUT' : 'POST', id ? `/${id}` : '', { said, locale })),
    keep: (id, body) => answered(send('POST', `/${id}/keep`, body)),
    act: async (method, path) => {
      const { ok, said } = await send(method, path);
      return ok ? null : (said?.error?.code ?? 'failed');
    },
  };
}
