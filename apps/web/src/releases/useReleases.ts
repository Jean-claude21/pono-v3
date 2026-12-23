import { useCallback, useEffect, useState } from 'react';
import type { ProjectReleasesResponse } from '@pono/contracts';

export interface Releases {
  read: ProjectReleasesResponse | null;
  failed: boolean;
  load: () => Promise<void>;
}

/** The releases of a project; while someone watches, read again when Pono says something moved. */
export function useReleases(slug: string, ready: boolean, watching: boolean): Releases {
  const [read, setRead] = useState<ProjectReleasesResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const base = `/v1/projects/${slug}/releases`;
  const load = useCallback(async () => {
    const response = await fetch(base, { credentials: 'same-origin' }).catch(() => null);
    setFailed(!response?.ok);
    if (response?.ok) setRead((await response.json()) as ProjectReleasesResponse);
  }, [base]);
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
  return { read, failed, load };
}
