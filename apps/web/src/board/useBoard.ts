import { useCallback, useEffect, useRef, useState } from 'react';
import type { BoardCard, BoardResponse } from '@pono/contracts';

export interface BoardRead {
  /** Null until the first reading. */
  cards: BoardCard[] | null;
  failed: boolean;
  load: () => Promise<void>;
}

/**
 * The board, read when it is opened, when the person comes back to the page and after each of their
 * answers (spec 053): never on a timer.
 */
export function useBoard(slug: string | null, on: boolean, initial: BoardCard[] | null): BoardRead {
  const [cards, setCards] = useState(initial);
  const [failed, setFailed] = useState(false);
  const turn = useRef(0);
  const has = useRef(initial !== null);
  const load = useCallback(async () => {
    const mine = (turn.current += 1);
    const response = await fetch(
      `/v1/me/board${slug ? `?project=${encodeURIComponent(slug)}` : ''}`,
      { credentials: 'same-origin' },
    ).catch(() => null);
    const read = response?.ok
      ? ((await response.json().catch(() => null)) as BoardResponse | null)
      : null;
    // An older answer never covers a newer one.
    if (mine !== turn.current) return;
    setFailed(!read);
    if (read) setCards(read.cards);
  }, [slug]);
  useEffect(() => {
    if (!on) return;
    if (!has.current) void load();
    has.current = false;
    const back = () => {
      if (document.visibilityState === 'visible') void load();
    };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [on, load]);
  return { cards, failed, load };
}
