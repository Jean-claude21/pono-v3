import { useState, type FormEvent } from 'react';
import { useRouter } from '@tanstack/react-router';
import { BRANDS, Icon } from '@pono/design';
import type { SpecListResponse, SpecResponse } from '@pono/contracts';
import { sendJson } from '@/account/viewer.ts';
import { INCLUDED, useIncluded } from '@/included/IncludedAgent.tsx';
import * as m from '@/paraglide/messages.js';
import { workProblem } from '@/works/labels.ts';

type Agent = SpecListResponse['agents'][number];

/** The request begun, its agent and what was sent: one for the whole project page (spec 038b). */
export interface RequestDraft {
  text: string;
  agent: Agent | null;
  sent: { id: string; number: string; title: string }[];
}

/** Ask for something: the same box, with the same draft, in the overview and among the specs. */
export function RequestBox({
  slug,
  agents,
  draft,
  onDraft,
  id,
}: Readonly<{
  slug: string;
  agents: Agent[];
  draft: RequestDraft;
  onDraft: (next: RequestDraft) => void;
  id: string;
}>) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const agent = draft.agent && agents.includes(draft.agent) ? draft.agent : (agents[0] ?? null);

  const trial = useIncluded(agent === null || agents.includes(INCLUDED));

  async function launch(event: FormEvent) {
    event.preventDefault();
    if (!agent) return;
    setBusy(true);
    setProblem(null);
    const response = await sendJson('POST', `/v1/projects/${slug}/specs`, {
      request: draft.text,
      agent,
      launch: true,
    }).catch(() => null);
    setBusy(false);
    if (!response) return setProblem(m.error_network());
    const body = (await response.json().catch(() => null)) as
      (SpecResponse & { error?: { code?: string } }) | null;
    if (!response.ok || !body?.id)
      return setProblem(
        body?.error?.code === 'invalid_spec'
          ? m.specs_error_invalid()
          : workProblem(body?.error?.code),
      );
    onDraft({
      text: '',
      agent,
      sent: [{ id: body.id, number: body.number, title: body.title }, ...draft.sent].slice(0, 3),
    });
    await router.invalidate();
  }

  return (
    <section className="box" aria-labelledby={`${id}-h`}>
      <header className="box-h">
        <h2 id={`${id}-h`}>{m.request_title()}</h2>
      </header>
      <div className="box-b">
        {agents.length === 0 ? (
          <p className="msg">
            {trial ? m.included_over_ask() : m.works_no_agent()}{' '}
            <a className="lnk" href="/connections?tab=agents">
              {m.works_no_agent_link()}
            </a>
          </p>
        ) : (
          <form className="works-form" onSubmit={launch}>
            <div className="field">
              <label htmlFor={`${id}-text`}>{m.specs_request_label()}</label>
              <textarea
                id={`${id}-text`}
                className="in-ta"
                rows={2}
                maxLength={8000}
                value={draft.text}
                onChange={(event) => onDraft({ ...draft, text: event.target.value })}
                aria-describedby={`${id}-hint`}
                required
              />
            </div>
            <div className="works-go">
              {agents.length > 1 ? (
                <div className="seg" role="radiogroup" aria-label={m.works_agent_label()}>
                  {agents.map((name) => (
                    <button
                      key={name}
                      type="button"
                      role="radio"
                      aria-checked={agent === name}
                      className={agent === name ? 'on' : undefined}
                      onClick={() => onDraft({ ...draft, agent: name })}
                    >
                      <Icon name={BRANDS[name]!.icon} />
                      {BRANDS[name]!.name}
                    </button>
                  ))}
                </div>
              ) : null}
              <span className="sp" />
              <button type="submit" className="btn" disabled={busy || draft.text.trim().length < 3}>
                {busy ? m.works_launching() : m.request_send()}
              </button>
            </div>
            {problem ? (
              <p className="err" role="alert">
                <Icon name="i-alert" />
                <span>{problem}</span>
              </p>
            ) : null}
            {draft.sent.map((spec) => (
              <p key={spec.id} className="st-note" role="status">
                {m.request_sent()}{' '}
                <a className="lnk" href={`/projects/${slug}/specs/${spec.id}`}>
                  {spec.number} {spec.title}
                </a>
              </p>
            ))}
            <p id={`${id}-hint`} className="st-note">
              {m.request_hint()}
              {agent === INCLUDED && trial
                ? ` ${m.included_hint({ percent: trial.leftPercent })}`
                : null}
            </p>
          </form>
        )}
      </div>
    </section>
  );
}
