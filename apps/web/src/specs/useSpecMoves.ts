import { useEffect, useRef } from 'react';

const TOGETHER_MS = 400;

/** The spec's page reads again when Pono moves it: a work starts, a check answers (spec 076). */
export function useSpecMoves(id: string, on: boolean, load: () => Promise<unknown>): void {
  const latest = useRef(load);
  latest.current = load;
  useEffect(() => {
    if (!on) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Several moves in a row are one reading.
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void latest.current(), TOGETHER_MS);
    };
    const events = new EventSource(`/v1/specs/${id}/events`);
    let lost = false;
    events.addEventListener('moved', soon);
    events.onerror = () => (lost = true);
    // Back after a cut: what moved meanwhile was not heard.
    events.onopen = () => {
      if (lost) soon();
      lost = false;
    };
    return () => {
      clearTimeout(timer);
      events.close();
    };
  }, [id, on]);
}
