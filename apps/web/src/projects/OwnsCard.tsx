import type { ProjectSheetResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { REGION_LABEL } from '@/projects/labels.ts';

type Row = ProjectSheetResponse['steps'][number];

/** What the project owns: repository, branches, checks, protection and databases (spec 005). */
export function OwnsCard({
  project,
  steps,
}: Readonly<Pick<ProjectSheetResponse, 'project' | 'steps'>>) {
  const step = (name: Row['step']) => steps.find((s) => s.step === name)!;
  const repository = step('repository');
  const protection = step('protection');
  const checks = step('ci');
  const database = (row: Row) =>
    row.done
      ? m.project_database_ready({
          region: (REGION_LABEL[row.detail ?? ''] ?? (() => row.detail ?? ''))(),
        })
      : '—';
  return (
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
  );
}
