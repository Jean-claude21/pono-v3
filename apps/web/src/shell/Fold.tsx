import { useEffect, useRef, useState } from 'react';
import * as m from '@/paraglide/messages.js';

const KEY = 'pono_folds';
const kept = (): Record<string, boolean> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, boolean>;
  } catch {
    return {};
  }
};

/** Shuts the block whose header holds it, and remembers it on this device (071). */
export function Fold({
  id,
  title,
  shut: first = false,
}: Readonly<{ id: string; title: string; shut?: boolean }>) {
  const button = useRef<HTMLButtonElement>(null);
  const [shut, setShut] = useState(first);
  useEffect(() => setShut(kept()[id] ?? first), [id, first]);
  // After every render: a block that changes its own class keeps its fold.
  useEffect(() => {
    button.current?.closest('.box')?.classList.toggle('shut', shut);
  });
  return (
    <button
      ref={button}
      type="button"
      className="fold"
      aria-expanded={!shut}
      aria-label={shut ? m.fold_open({ title }) : m.fold_shut({ title })}
      onClick={() => {
        setShut(!shut);
        try {
          localStorage.setItem(KEY, JSON.stringify({ ...kept(), [id]: !shut }));
        } catch {
          // Without storage the block folds for this visit only.
        }
      }}
    >
      <svg viewBox="0 0 14 14" aria-hidden="true">
        <path d="M3 5l4 4 4-4" />
      </svg>
    </button>
  );
}
