import type { SpecDetailResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { decisionLabel } from '@/specs/labels.ts';
import { WORK_STATE_LABEL, type WorkState } from '@/works/labels.ts';
import { moment } from './labels.ts';

interface Line {
  at: string;
  text: string;
  detail?: string;
  href?: string;
}

/** What happened to a spec, the latest first: the person's words and the agent's works. */
export function Log({ slug, detail }: Readonly<{ slug: string; detail: SpecDetailResponse }>) {
  const lines: Line[] = [
    { at: detail.spec.createdAt, text: m.board_log_asked() },
    ...detail.works.map((work) => ({
      at: work.endedAt ?? work.createdAt,
      text: m.board_log_work({
        state: (WORK_STATE_LABEL[work.state as WorkState] ?? (() => work.state))(),
      }),
      href: `/projects/${slug}/works/${work.id}`,
    })),
    ...detail.decisions.map((said) => ({
      at: said.at,
      text: decisionLabel(said.gate, said.answer, said.source),
      ...(said.comment ? { detail: said.comment } : {}),
    })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return (
    <ol className="klog">
      {lines.map((line, i) => (
        <li key={i}>
          <span>
            {line.href ? (
              <a className="lnk" href={line.href}>
                {line.text}
              </a>
            ) : (
              line.text
            )}
            {line.detail ? <small>{line.detail}</small> : null}
          </span>
          <time className="num" dateTime={line.at}>
            {moment(line.at)}
          </time>
        </li>
      ))}
    </ol>
  );
}
