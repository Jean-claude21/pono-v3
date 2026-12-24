import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from '@tanstack/react-router';
import { BRANDS, Icon } from '@pono/design';
import type { HelpWorksResponse, SharedProjectResponse } from '@pono/contracts';
import { Said } from '@/members/HelpCard.tsx';
import { memberProblem } from '@/members/labels.ts';
import * as m from '@/paraglide/messages.js';
import { send } from '@/tools/useTools.ts';
import { dateTime, WORK_STATE_LABEL, workStateClass } from '@/works/labels.ts';

/** What the operator reads first, and the one thing they write (spec 040). */
export function Helping({
  id,
  owner,
  help,
}: Readonly<{ id: string; owner: string; help: NonNullable<SharedProjectResponse['help']> }>) {
  const router = useRouter();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function answer(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const code = await send('PUT', `/v1/shared/${id}/help`, { answer: text });
    setProblem(code);
    if (!code) {
      setText('');
      await router.invalidate();
    }
    setBusy(false);
  }

  return (
    <section className="box" aria-labelledby="helping-h">
      <header className="box-h">
        <h2 id="helping-h">{m.helping_title()}</h2>
      </header>
      <form className="box-b stack" onSubmit={(e) => void answer(e)}>
        <Said by={owner} text={help.reason} />
        {help.answer ? <Said by={m.helping_answered()} text={help.answer} /> : null}
        <div className="field">
          <label htmlFor="helping-answer">
            {help.answer ? m.helping_replace() : m.helping_answer()}
          </label>
          <textarea
            id="helping-answer"
            className="in-ta"
            rows={3}
            maxLength={4000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            required
          />
        </div>
        {problem ? (
          <p className="err" role="alert">
            <Icon name="i-alert" />
            <span>{memberProblem(problem)}</span>
          </p>
        ) : null}
        <div className="acts">
          <button type="submit" className="btn pri" disabled={busy || !text.trim()}>
            {busy ? m.help_asking() : m.helping_send()}
          </button>
        </div>
        <p className="st-note">{m.helping_until({ date: dateTime(help.expiresAt), owner })}</p>
      </form>
    </section>
  );
}

/** The works of the project, read when the tab opens: opening it is written for the owner. */
export function HelpWorks({ id, on }: Readonly<{ id: string; on: boolean }>) {
  const [read, setRead] = useState<HelpWorksResponse | 'failed' | null>(null);
  useEffect(() => {
    if (!on || (read && read !== 'failed')) return;
    void fetch(`/v1/shared/${id}/works`, { credentials: 'same-origin' })
      .then(async (r) => (r.ok ? ((await r.json()) as HelpWorksResponse) : 'failed'))
      .catch(() => 'failed' as const)
      .then((value) => setRead(value as HelpWorksResponse | 'failed'));
  }, [on, id]);
  if (!read) return <p className="st-note">{m.people_loading()}</p>;
  if (read === 'failed') return <p className="box pg-empty">{m.error_network()}</p>;
  if (!read.works.length) return <p className="box pg-empty">{m.works_empty()}</p>;
  return (
    <ul className="projects works">
      {read.works.map((work) => (
        <li key={work.id}>
          <a href={`/shared/${id}/works/${work.id}`}>
            <span className="projects-name">{work.request.split('\n')[0]}</span>
            <span className={workStateClass(work.state)}>
              <i aria-hidden="true" />
              {WORK_STATE_LABEL[work.state]()}
            </span>
            <span className="projects-idea">
              <Icon name={BRANDS[work.agent]!.icon} />
              {BRANDS[work.agent]!.name} · {dateTime(work.createdAt)}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
