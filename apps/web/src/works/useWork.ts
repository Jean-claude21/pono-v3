import { useEffect, useState } from 'react';
import type { WorkDetailResponse, WorkItemResponse } from '@pono/contracts';
import { isLive } from '@/works/labels.ts';

export interface Shot {
  key: string;
  text: string;
  at: string;
}

/** The captures of a work that are ready, each with the step it shows. */
export function shotsOf(detail: WorkDetailResponse | null): Shot[] {
  const ready = new Set(detail?.captures ?? []);
  return (detail?.items ?? []).flatMap(({ at, item }) =>
    item.kind === 'step' && ready.has(item.key) ? [{ key: item.key, text: item.text, at }] : [],
  );
}

/** A work, followed live while it runs (the same stream as the work page). */
export function useWork(workId: string | null): WorkDetailResponse | null {
  const [detail, setDetail] = useState<WorkDetailResponse | null>(null);
  useEffect(() => {
    setDetail(null);
    if (!workId) return;
    let closed = false;
    let source: EventSource | null = null;
    void fetch(`/v1/works/${workId}`, { credentials: 'same-origin' })
      .then((response) => (response.ok ? (response.json() as Promise<WorkDetailResponse>) : null))
      .then((loaded) => {
        if (closed || !loaded) return;
        setDetail(loaded);
        if (!isLive(loaded.work.state)) return;
        source = new EventSource(`/v1/works/${workId}/stream`);
        source.addEventListener('item', (event) => {
          const item = JSON.parse((event as MessageEvent<string>).data) as WorkItemResponse;
          setDetail((d) =>
            d && !d.items.some((i) => i.seq === item.seq)
              ? { ...d, items: [...d.items, item].sort((a, b) => a.seq - b.seq) }
              : d,
          );
        });
        source.addEventListener('capture', (event) => {
          const { key } = JSON.parse((event as MessageEvent<string>).data) as { key: string };
          setDetail((d) =>
            d && !d.captures.includes(key) ? { ...d, captures: [...d.captures, key] } : d,
          );
        });
        source.addEventListener('work', (event) => {
          const work = JSON.parse(
            (event as MessageEvent<string>).data,
          ) as WorkDetailResponse['work'];
          setDetail((d) => (d ? { ...d, work } : d));
          if (!isLive(work.state)) source?.close();
        });
      })
      .catch(() => undefined);
    return () => {
      closed = true;
      source?.close();
    };
  }, [workId]);
  return detail;
}
