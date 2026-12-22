import { useState, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { BRANDS, Icon } from '@pono/design';
import type { SpecListResponse, SpecResponse } from '@pono/contracts';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { gateNote, needsPerson, SPEC_STATE_LABEL, specStateClass } from '@/specs/labels.ts';
import { workProblem } from '@/works/labels.ts';

type Agent = SpecListResponse['agents'][number];

function SpecRow({ slug, spec }: { slug: string; spec: SpecResponse }) {
  const note = gateNote(spec);
  // Its place in the list already says that it waits its turn.
  const ordinary = spec.gate === 'queued' && !spec.independent && !spec.askWaiting;
  return (
    <li>
      <a href={`/projects/${slug}/specs/${spec.id}`}>
        <span className="projects-name">
          <span className="mono spec-no">{spec.number}</span> {spec.title}
        </span>
        <span className={specStateClass(spec.state)}>
          <i aria-hidden="true" />
          {SPEC_STATE_LABEL[spec.state]()}
        </span>
        {note && !ordinary ? <span className="projects-idea">{note}</span> : null}
      </a>
    </li>
  );
}

/** The project's specs: the request to launch, what waits for the person, the queue. */
export function SpecsCard({ slug, initial }: { slug: string; initial: SpecListResponse }) {
  const navigate = useNavigate();
  const [request, setRequest] = useState('');
  const [agent, setAgent] = useState<Agent | null>(initial.agents[0] ?? null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const waiting = initial.specs.filter(needsPerson);
  const others = initial.specs.filter((s) => !needsPerson(s));

  async function launch(event: FormEvent) {
    event.preventDefault();
    if (!agent) return;
    setBusy(true);
    setProblem(null);
    const response = await sendJson('POST', `/v1/projects/${slug}/specs`, {
      request,
      agent,
      launch: true,
    }).catch(() => null);
    if (!response) {
      setBusy(false);
      return setProblem(m.error_network());
    }
    const body = (await response.json().catch(() => null)) as
      (SpecResponse & { error?: { code?: string } }) | null;
    if (!response.ok || !body?.id) {
      setBusy(false);
      return setProblem(
        body?.error?.code === 'invalid_spec'
          ? m.specs_error_invalid()
          : workProblem(body?.error?.code),
      );
    }
    await navigate({ to: '/projects/$slug/specs/$id', params: { slug, id: body.id } });
  }

  return (
    <section className="box" aria-labelledby="specs">
      <header className="box-h">
        <h2 id="specs">{m.specs_title()}</h2>
      </header>
      <div className="box-b works-b">
        {waiting.length ? (
          <div className="works-recent">
            <h3>{m.specs_to_decide()}</h3>
            <ul className="projects works decide">
              {waiting.map((spec) => (
                <SpecRow key={spec.id} slug={slug} spec={spec} />
              ))}
            </ul>
          </div>
        ) : null}

        {initial.agents.length === 0 ? (
          <p className="msg">
            {m.works_no_agent()}{' '}
            <a className="lnk" href="/agents">
              {m.works_no_agent_link()}
            </a>
          </p>
        ) : (
          <form className="works-form" onSubmit={launch}>
            <div className="field">
              <label htmlFor="spec-request">{m.specs_request_label()}</label>
              <textarea
                id="spec-request"
                className="in-ta"
                rows={4}
                maxLength={8000}
                value={request}
                onChange={(event) => setRequest(event.target.value)}
                aria-describedby="spec-request-hint"
                required
              />
              <p id="spec-request-hint" className="st-note">
                {m.specs_request_hint()}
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
                {busy ? m.works_launching() : m.specs_launch()}
              </button>
            </div>
            {problem ? (
              <p className="err" role="alert">
                <Icon name="i-alert" />
                <span>{problem}</span>
              </p>
            ) : null}
            <p className="st-note">{m.specs_launch_note()}</p>
          </form>
        )}

        {initial.specs.length === 0 ? (
          <p className="st-note">{m.specs_empty()}</p>
        ) : others.length ? (
          <div className="works-recent">
            <h3>{m.specs_queue()}</h3>
            <ul className="projects works">
              {others.map((spec) => (
                <SpecRow key={spec.id} slug={slug} spec={spec} />
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}
