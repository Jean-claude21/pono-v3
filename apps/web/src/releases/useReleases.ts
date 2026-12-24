import { useCallback, useEffect, useState } from 'react';
import type {
  LiveChecksResponse,
  LiveReleasesResponse,
  ProjectReleasesResponse,
  SignalsResponse,
} from '@pono/contracts';

export interface Releases {
  read: ProjectReleasesResponse | null;
  live: LiveReleasesResponse | null;
  /** Read only while someone looks at them: they ask the code host. */
  checks: LiveChecksResponse | 'unread' | null;
  /** What broke since it is online; read while someone looks. */
  signals: SignalsResponse | null;
  failed: boolean;
  /** Somebody looks at them now. */
  watching: boolean;
  load: () => Promise<void>;
}

async function get<T>(path: string): Promise<T | null> {
  const response = await fetch(path, { credentials: 'same-origin' }).catch(() => null);
  return response?.ok ? ((await response.json()) as T) : null;
}

/** The releases of a project; while someone watches, read again when Pono says something moved. */
export function useReleases(slug: string, ready: boolean, watching: boolean): Releases {
  const [read, setRead] = useState<ProjectReleasesResponse | null>(null);
  const [live, setLive] = useState<LiveReleasesResponse | null>(null);
  const [checks, setChecks] = useState<Releases['checks']>(null);
  const [signals, setSignals] = useState<SignalsResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const base = `/v1/projects/${slug}/releases`;
  const load = useCallback(async () => {
    const [test, online] = await Promise.all([
      get<ProjectReleasesResponse>(base),
      get<LiveReleasesResponse>(`${base}/live`),
    ]);
    setFailed(!test || !online);
    if (test) setRead(test);
    if (online) setLive(online);
    if (!watching || !test?.hosting) return;
    const [ready, broken] = await Promise.all([
      get<LiveChecksResponse>(`${base}/live/checks`),
      get<SignalsResponse>(`/v1/projects/${slug}/signals`),
    ]);
    setChecks(ready ?? 'unread');
    if (broken) setSignals(broken);
  }, [base, slug, watching]);
  useEffect(() => {
    if (ready) void load();
  }, [ready, load]);
  useEffect(() => {
    if (!ready || !watching) return;
    const events = new EventSource(`${base}/events`);
    let lost = false;
    events.addEventListener('moved', () => void load());
    events.onerror = () => (lost = true);
    // Back after a cut: what moved meanwhile was not heard.
    events.onopen = () => {
      if (lost) void load();
      lost = false;
    };
    return () => events.close();
  }, [base, ready, watching, load]);
  return { read, live, checks, signals, failed, watching, load };
}
