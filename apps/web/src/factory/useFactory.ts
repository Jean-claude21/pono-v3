import { useCallback, useEffect, useState } from 'react';
import type {
  AutonomyResponse,
  AutonomySettings,
  StepsChange,
  StepsResponse,
  WakeUpsResponse,
} from '@pono/contracts';
import { sendJson } from '@/account/viewer.ts';

export interface FactoryRead {
  autonomy: AutonomyResponse;
  steps: StepsResponse;
  /** Null while Pono hears nothing from the code host. */
  sources: WakeUpsResponse['sources'];
}

const get = async <T>(path: string): Promise<T | null> =>
  fetch(path, { credentials: 'same-origin' })
    .then((r) => (r.ok ? (r.json() as Promise<T>) : null))
    .catch(() => null);

/**
 * What the factory shows is kept elsewhere (autonomy, checks, wake-ups): it reads and writes the same
 * settings as the chat and the other tabs, again each time its tab opens.
 */
export function useFactory(slug: string, on: boolean) {
  const base = `/v1/projects/${slug}`;
  const [read, setRead] = useState<FactoryRead | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [autonomy, steps, wakes] = await Promise.all([
      get<AutonomyResponse>(`${base}/autonomy`),
      get<StepsResponse>(`${base}/steps`),
      get<WakeUpsResponse>(`${base}/wake-ups`),
    ]);
    setFailed(!autonomy || !steps);
    if (autonomy && steps) setRead({ autonomy, steps, sources: wakes?.sources ?? null });
  }, [base]);
  useEffect(() => {
    if (on) void load();
  }, [on, load]);

  async function put(path: string, change: unknown, kept: (said: never) => Partial<FactoryRead>) {
    // Never disabled while saving: the keyboard would lose its place.
    if (saving) return false;
    setSaving(true);
    setProblem(null);
    const response = await sendJson('PUT', base + path, change).catch(() => null);
    const said = (await response?.json().catch(() => null)) as { error?: { code?: string } } | null;
    setSaving(false);
    if (!response?.ok) {
      setProblem(said?.error?.code ?? 'failed');
      return false;
    }
    setRead((now) => now && { ...now, ...kept(said as never) });
    return true;
  }

  return {
    read,
    failed,
    saving,
    problem,
    setAutonomy: (change: Partial<AutonomySettings>) =>
      put('/autonomy', change, (autonomy: AutonomyResponse) => ({ autonomy })),
    setSteps: (change: StepsChange) => put('/steps', change, (steps: StepsResponse) => ({ steps })),
    setIssues: (issues: boolean) =>
      put('/wake-ups/sources', { issues }, () => ({
        sources: { remarks: true, ...read?.sources, issues },
      })),
  };
}
export type Factory = ReturnType<typeof useFactory>;
