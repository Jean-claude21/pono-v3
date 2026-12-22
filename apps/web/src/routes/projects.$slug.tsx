import { useState } from 'react';
import { createFileRoute, notFound, useRouter } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import { Icon } from '@pono/design';
import type {
  ProjectSheetResponse,
  SandboxResponse,
  SpecListResponse,
  WorkListResponse,
} from '@pono/contracts';
import { requireMember } from '@/account/guards.ts';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import {
  PROJECT_PROBLEM,
  REGION_LABEL,
  STATE_LABEL,
  STEP_LABEL,
  stateClass,
} from '@/projects/labels.ts';
import { SandboxCard } from '@/projects/SandboxCard.tsx';
import { Shell } from '@/shell/Shell.tsx';
import { WorksCard } from '@/works/WorksCard.tsx';
import { SpecsCard } from '@/specs/SpecsCard.tsx';
import { PhotosCard } from '@/projects/PhotosCard.tsx';
import { DeleteCard } from '@/projects/DeleteCard.tsx';
import { AutonomyCard } from '@/projects/AutonomyCard.tsx';
import { SecretsCard } from '@/projects/SecretsCard.tsx';
import { NowCard } from '@/projects/NowCard.tsx';
import { RoadmapCard } from '@/roadmap/RoadmapCard.tsx';

const loadSheet = createServerFn({ method: 'GET' })
  .validator((slug: string) => slug)
  .handler(async ({ data: slug }) => {
    const response = await fetch(
      `${process.env.PONO_API_URL ?? 'http://127.0.0.1:8787'}/v1/projects/${encodeURIComponent(slug)}`,
      { headers: { cookie: getRequestHeader('cookie') ?? '' } },
    );
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`project: ${response.status}`);
    return (await response.json()) as ProjectSheetResponse;
  });

/** The project's sandbox; `null` when this server cannot open sandboxes. */
const loadSandbox = createServerFn({ method: 'GET' })
  .validator((slug: string) => slug)
  .handler(async ({ data: slug }) => {
    const response = await fetch(
      `${process.env.PONO_API_URL ?? 'http://127.0.0.1:8787'}/v1/projects/${encodeURIComponent(slug)}/sandbox`,
      { headers: { cookie: getRequestHeader('cookie') ?? '' } },
    );
    if (!response.ok) return null;
    return (await response.json()) as SandboxResponse;
  });

/** The project's works and the agents this person can launch; `null` when unavailable. */
const loadWorks = createServerFn({ method: 'GET' })
  .validator((slug: string) => slug)
  .handler(async ({ data: slug }) => {
    const response = await fetch(
      `${process.env.PONO_API_URL ?? 'http://127.0.0.1:8787'}/v1/projects/${encodeURIComponent(slug)}/works`,
      { headers: { cookie: getRequestHeader('cookie') ?? '' } },
    );
    if (!response.ok) return null;
    return (await response.json()) as WorkListResponse;
  });

/** The project's specs and the agents this person can launch; `null` when unavailable. */
const loadSpecs = createServerFn({ method: 'GET' })
  .validator((slug: string) => slug)
  .handler(async ({ data: slug }) => {
    const response = await fetch(
      `${process.env.PONO_API_URL ?? 'http://127.0.0.1:8787'}/v1/projects/${encodeURIComponent(slug)}/specs`,
      { headers: { cookie: getRequestHeader('cookie') ?? '' } },
    );
    if (!response.ok) return null;
    return (await response.json()) as SpecListResponse;
  });

export const Route = createFileRoute('/projects/$slug')({
  beforeLoad: ({ context }) => ({ viewer: requireMember(context.viewer) }),
  loader: async ({ params }) => {
    const sheet = await loadSheet({ data: params.slug });
    if (!sheet) throw notFound();
    const ready = sheet.project.state === 'ready';
    const [sandbox, works, specs] = ready
      ? await Promise.all([
          loadSandbox({ data: params.slug }),
          loadWorks({ data: params.slug }),
          loadSpecs({ data: params.slug }),
        ])
      : [null, null, null];
    return { ...sheet, sandbox, works, specs };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.project.name ?? m.nav_projects()} · ${m.meta_title()}` }],
  }),
  component: ProjectSheet,
});

type Row = ProjectSheetResponse['steps'][number];

function ProjectSheet() {
  const { viewer } = Route.useRouteContext();
  const { project, steps, sandbox, works, specs } = Route.useLoaderData();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const step = (name: Row['step']) => steps.find((s) => s.step === name)!;
  const repository = step('repository');
  const protection = step('protection');
  const checks = step('ci');

  async function resume() {
    setBusy(true);
    setProblem(null);
    const response = await sendJson('POST', `/v1/projects/${project.slug}/resume`).catch(
      () => null,
    );
    setBusy(false);
    if (!response) return setProblem(m.error_network());
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as {
        error?: { code?: string };
      } | null;
      return setProblem(
        (PROJECT_PROBLEM[body?.error?.code ?? ''] ?? PROJECT_PROBLEM.host_failed!)(),
      );
    }
    await router.invalidate();
  }

  const database = (row: Row) =>
    row.done
      ? m.project_database_ready({
          region: (REGION_LABEL[row.detail ?? ''] ?? (() => row.detail ?? ''))(),
        })
      : '—';

  return (
    <Shell title={project.name} current="/projects" viewer={viewer}>
      <div className="thread">
        <div className="col">
          <div className="projects-head">
            <a className="btn ghost" href="/projects">
              <Icon name="i-back" />
              {m.nav_projects()}
            </a>
            <span className={stateClass(project.state)}>
              <i aria-hidden="true" />
              {STATE_LABEL[project.state]()}
            </span>
          </div>
          {project.idea ? <p className="msg">{project.idea}</p> : null}

          {project.state === 'failed' && project.failedStep ? (
            <div className="box">
              <div className="box-b agent-form">
                <p className="err" role="alert">
                  <Icon name="i-alert" />
                  <span>
                    {m.project_failed_at({ step: STEP_LABEL[project.failedStep]() })}{' '}
                    {(PROJECT_PROBLEM[project.failure ?? ''] ?? PROJECT_PROBLEM.host_failed!)()}
                  </span>
                </p>
                {problem ? <p className="err">{problem}</p> : null}
                <div className="acts">
                  {project.failure === 'reconnect_required' ? (
                    <a
                      className="btn pri"
                      href={`/auth/reconnect?next=${encodeURIComponent(`/projects/${project.slug}`)}`}
                    >
                      {m.project_reconnect()}
                    </a>
                  ) : null}
                  <button
                    type="button"
                    className={project.failure === 'reconnect_required' ? 'btn' : 'btn pri'}
                    onClick={resume}
                    disabled={busy}
                  >
                    {busy ? m.project_resuming() : m.project_resume()}
                  </button>
                </div>
                <p className="st-note">{m.project_resume_note()}</p>
              </div>
            </div>
          ) : null}

          {project.state === 'ready' && specs ? (
            <NowCard slug={project.slug} specs={specs.specs} />
          ) : null}
          {project.state === 'ready' && specs ? (
            <SpecsCard slug={project.slug} initial={specs} />
          ) : null}
          {project.state === 'ready' ? <RoadmapCard slug={project.slug} /> : null}
          {project.state === 'ready' ? <AutonomyCard slug={project.slug} /> : null}
          {project.state === 'ready' ? <PhotosCard slug={project.slug} /> : null}
          {project.state === 'ready' ? <SecretsCard slug={project.slug} /> : null}
          {project.state === 'ready' && sandbox && works && works.works.length ? (
            <WorksCard slug={project.slug} initial={works} launcher={false} />
          ) : null}

          <section className="box" aria-labelledby="owns">
            <header className="box-h">
              <h2 id="owns">{m.project_owns()}</h2>
            </header>
            <dl className="box-b sheet">
              <div>
                <dt>{m.project_repository()}</dt>
                <dd>
                  {repository.done && repository.url ? (
                    <a href={repository.url} target="_blank" rel="noreferrer">
                      {repository.externalId}
                    </a>
                  ) : (
                    '—'
                  )}
                  {project.origin === 'imported' ? (
                    <small className="sheet-n">{m.project_origin_imported()}</small>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt>{m.project_branches()}</dt>
                <dd>{step('staging_branch').done ? m.project_branches_value() : '—'}</dd>
              </div>
              <div>
                <dt>{m.project_checks()}</dt>
                <dd>
                  {checks.done && checks.detail === 'installed'
                    ? m.project_checks_on()
                    : checks.done && checks.detail === 'existing'
                      ? m.project_checks_existing()
                      : checks.done || project.state === 'ready'
                        ? m.project_checks_unavailable()
                        : '—'}
                </dd>
              </div>
              <div>
                <dt>{m.project_protection()}</dt>
                <dd>
                  {!protection.done
                    ? '—'
                    : protection.detail === 'protected'
                      ? m.project_protection_on()
                      : m.project_protection_unavailable()}
                </dd>
              </div>
              <div>
                <dt>{m.project_database_production()}</dt>
                <dd>{database(step('database_production'))}</dd>
              </div>
              <div>
                <dt>{m.project_database_staging()}</dt>
                <dd>{database(step('database_staging'))}</dd>
              </div>
            </dl>
          </section>

          {project.state === 'ready' ? <SandboxCard slug={project.slug} initial={sandbox} /> : null}

          <section className="box" aria-labelledby="steps">
            <header className="box-h">
              <h2 id="steps">{m.project_steps()}</h2>
            </header>
            <ol className="box-b steps-list">
              {steps.map((row) => {
                const failed = project.state === 'failed' && project.failedStep === row.step;
                return (
                  <li
                    key={row.step}
                    className={row.done ? 'is-done' : failed ? 'is-failed' : undefined}
                  >
                    <Icon name={row.done ? 'i-check' : failed ? 'i-alert' : 'i-minus'} />
                    {STEP_LABEL[row.step]()}
                  </li>
                );
              })}
            </ol>
          </section>

          {project.state === 'creating' ? null : (
            <DeleteCard
              slug={project.slug}
              name={project.name}
              repository={repository.done ? repository.externalId : null}
              imported={project.origin === 'imported'}
            />
          )}
        </div>
      </div>
    </Shell>
  );
}
