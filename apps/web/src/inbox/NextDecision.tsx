import { useEffect, useState } from 'react';
import * as m from '@/paraglide/messages.js';
import { decisionsOf, decisionTitle, nextDecision, readWaiting, type Decision } from './waiting.ts';

export interface After {
  next: Decision | null;
  left: number;
}

/** Read once an answer was taken: what to decide now, and how many are left (spec 038b). */
export function useAfter(answered: boolean, slug: string, path: string): After | null {
  const [after, setAfter] = useState<After | null>(null);
  useEffect(() => {
    if (!answered) return setAfter(null);
    let live = true;
    void readWaiting().then((waiting) => {
      if (!live || !waiting) return;
      const all = decisionsOf(waiting.items);
      setAfter({
        next: nextDecision(all, slug, path),
        left: all.filter((d) => d.path.split('?')[0] !== path).length,
      });
    });
    return () => {
      live = false;
    };
  }, [answered, slug, path]);
  return after;
}

export function NextDecision({ after }: Readonly<{ after: After | null }>) {
  if (!after) return null;
  if (!after.next) return <p className="msg">{m.next_none()}</p>;
  return (
    <div className="nx">
      <small>{m.next_label({ project: after.next.project.name })}</small>
      <b>{decisionTitle(after.next)}</b>
      <div className="acts">
        <a className="btn pri" href={after.next.path}>
          {m.next_open()}
        </a>
      </div>
      <small>{m.next_left({ count: String(after.left) })}</small>
    </div>
  );
}
