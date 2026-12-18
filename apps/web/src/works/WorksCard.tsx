import { useState, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { BRANDS, Icon } from '@pono/design';
import type { WorkListResponse, WorkResponse } from '@pono/contracts';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { dateTime, isLive, WORK_STATE_LABEL, workProblem, workStateClass } from '@/works/labels.ts';

type Agent = WorkListResponse['agents'][number];

/** The project's works: the request to give the agent, then the recent works. */
export function WorksCard({
  slug,
  initial,
  launcher = true,
}: {
  slug: string;
  initial: WorkListResponse;
  /** Off when the specs card launches requests (spec 009). */
  launcher?: boolean;
}) {
  const navigate = useNavigate();
  const [request, setRequest] = useState('');
  const [agent, setAgent] = useState<Agent | null>(initial.agents[0] ?? null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const live = initial.works.find((work) => isLive(work.state));

  async function launch(event: FormEvent) {
    event.preventDefault();
    if (!agent) return;
    setBusy(true);
    setProblem(null);
    const response = await sendJson('POST', `/v1/projects/${slug}/works`, {
      prompt: request,
      agent,
    }).catch(() => null);
    if (!response) {
      setBusy(false);
      return setProblem(m.error_network());
    }
    const body = (await response.json().catch(() => null)) as
      (WorkResponse & { error?: { code?: string } }) | null;
    if (!response.ok || !body?.id) {
      setBusy(false);
      return setProblem(workProblem(body?.error?.code));
    }
    await navigate({ to: '/projects/$slug/works/$id', params: { slug, id: body.id } });
  }

  return (
    <section className="box" aria-labelledby="works">
      <header className="box-h">
        <h2 id="works">{m.works_title()}</h2>
      </header>
      <div className="box-b works-b">
        {!launcher ? null : initial.agents.length === 0 ? (
          <p className="msg">
            {m.works_no_agent()}{' '}
            <a className="lnk" href="/agents">
              {m.works_no_agent_link()}
            </a>
          </p>
        ) : live ? (
          <p className="msg">
            {m.works_busy_note()}{' '}
            <a className="lnk" href={`/projects/${slug}/works/${live.id}`}>
              {live.request.split('\n')[0]}
            </a>
          </p>
        ) : (
          <form className="works-form" onSubmit={launch}>
            <div className="field">
              <label htmlFor="work-request">{m.works_request_label()}</label>
              <textarea
                id="work-request"
                className="in-ta"
                rows={4}
                maxLength={8000}
                value={request}
                onChange={(event) => setRequest(event.target.value)}
                aria-describedby="work-request-hint"
                required
              />
              <p id="work-request-hint" className="st-note">
                {m.works_request_hint()}
              </p>
            </div>
            <div className="works-go">
              {initial.agents.length > 1 ? (
                <div className="seg" role="radiogroup" aria-label={m.works_agent_label()}>
                  {initial.agents.map((name) => (
                    <button
                      key={name}
                      type="button"
                      role="radio"
                      aria-checked={agent === name}
                      className={agent === name ? 'on' : undefined}
                      onClick={() => setAgent(name)}
                    >
                      <Icon name={BRANDS[name]!.icon} />
                      {BRANDS[name]!.name}
                    </button>
                  ))}
                </div>
              ) : (
                <span className="works-agent">
                  <Icon name={BRANDS[initial.agents[0]!]!.icon} />
                  {BRANDS[initial.agents[0]!]!.name}
                </span>
              )}
              <span className="sp" />
              <button
                type="submit"
                className="btn pri"
                disabled={busy || request.trim().length < 3}
              >
                {busy ? m.works_launching() : m.works_launch()}
              </button>
            </div>
            {problem ? (
              <p className="err" role="alert">
                <Icon name="i-alert" />
                <span>{problem}</span>
              </p>
            ) : null}
            <p className="st-note">{m.works_launch_note()}</p>
          </form>
        )}

        {initial.works.length === 0 ? (
          <p className="st-note">{m.works_empty()}</p>
        ) : (
          <div className="works-recent">
            <h3>{m.works_recent()}</h3>
            <ul className="projects works">
              {initial.works.map((work) => (
                <li key={work.id}>
                  <a href={`/projects/${slug}/works/${work.id}`}>
                    <span className="projects-name">{work.request.split('\n')[0]}</span>
                    <span className={workStateClass(work.state)}>
                      <i aria-hidden="true" />
                      {WORK_STATE_LABEL[work.state]()}
                    </span>
                    <span className="projects-idea">
                      <Icon name={BRANDS[work.agent]!.icon} />
                      {BRANDS[work.agent]!.name} · {dateTime(work.createdAt)}
                      {work.branch ? (
                        <>
                          {' · '}
                          <span className="mono">{work.branch}</span>
                        </>
                      ) : null}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
