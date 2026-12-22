import { useState } from 'react';
import * as m from '@/paraglide/messages.js';
import { clock } from '@/works/labels.ts';
import type { Shot } from '@/works/useWork.ts';

export const captureUrl = (workId: string, key: string) =>
  `/v1/works/${workId}/captures/${encodeURIComponent(key)}`;

/** The application as the work's captures show it: the latest large, the others to choose. */
export function Shots({
  workId,
  shots,
  empty,
}: Readonly<{ workId: string | null; shots: Shot[]; empty: string }>) {
  const [shown, setShown] = useState<string | null>(null);
  const main = shots.find((s) => s.key === shown) ?? shots[shots.length - 1] ?? null;
  if (!main || !workId) return <p className="now-empty">{empty}</p>;
  return (
    <figure className="shots">
      <a
        className="shot"
        href={captureUrl(workId, main.key)}
        target="_blank"
        rel="noreferrer"
        title={m.work_capture_open()}
      >
        <img src={captureUrl(workId, main.key)} alt={m.work_capture_alt({ text: main.text })} />
      </a>
      <figcaption>
        <time dateTime={main.at}>{clock(main.at)}</time> {main.text}
      </figcaption>
      {shots.length > 1 ? (
        <ul className="now-thumbs" aria-label={m.now_captures()}>
          {shots.slice(-6).map((shot) => (
            <li key={shot.key}>
              <button
                type="button"
                aria-pressed={shot.key === main.key}
                title={shot.text}
                onClick={() => setShown(shot.key)}
              >
                <img
                  src={captureUrl(workId, shot.key)}
                  alt={m.work_capture_alt({ text: shot.text })}
                  loading="lazy"
                />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </figure>
  );
}
