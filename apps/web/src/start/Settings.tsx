import type { ProjectLevel } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { DatabaseField, type DatabaseChoice } from '@/tools/DatabaseField.tsx';
import type { Means } from './opened.tsx';

/** What version 1 is for (spec 061): how far the plan goes. */
const LEVELS: { id: ProjectLevel; name: () => string; detail: () => string }[] = [
  { id: 'trial', name: m.level_trial, detail: m.level_trial_detail },
  { id: 'launch', name: m.level_launch, detail: m.level_launch_detail },
  { id: 'full', name: m.level_full, detail: m.level_full_detail },
];

/** How the project is made: everything has a default, so nobody has to open it (spec 072, C12). */
export function Settings({
  tools,
  stack,
  slug,
  level,
  onLevel: setLevel,
  starter,
  onStarter: setStarter,
  database,
  onDatabase: setDatabase,
}: Readonly<
  Means & {
    slug: string;
    level: ProjectLevel;
    onLevel: (level: ProjectLevel) => void;
    starter: 'app' | 'none';
    onStarter: (starter: 'app' | 'none') => void;
    database: DatabaseChoice | null;
    onDatabase: (database: DatabaseChoice | null) => void;
  }
>) {
  const given = (stack ?? []).filter((s) => s.category !== 'database');
  const ready = given.filter((s) => !s.needs);
  const missing = given.filter((s) => s.needs);
  const names = (list: typeof given) =>
    [...new Set(list.map((s) => tools?.kinds.find((k) => k.id === s.kind)?.name ?? s.kind))].join(
      ', ',
    );
  return (
    <>
      <fieldset className="imp">
        <legend>{m.level_choose()}</legend>
        <div className="imp-list">
          {LEVELS.map(({ id, name, detail }) => (
            <label key={id} className={level === id ? 'imp-r on' : 'imp-r'}>
              <input
                type="radio"
                name="level"
                value={id}
                checked={level === id}
                onChange={() => setLevel(id)}
              />
              <span className="imp-t">
                <b>{name()}</b>
                {id === 'launch' ? <small>{m.starter_recommended()}</small> : null}
              </span>
              <span className="imp-d">{detail()}</span>
            </label>
          ))}
        </div>
        <p className="st-note">{m.level_note()}</p>
      </fieldset>
      <fieldset className="imp">
        <legend>{m.starter_choose()}</legend>
        <div className="imp-list">
          {(['app', 'none'] as const).map((value) => (
            <label key={value} className={starter === value ? 'imp-r on' : 'imp-r'}>
              <input
                type="radio"
                name="starter"
                value={value}
                checked={starter === value}
                onChange={() => setStarter(value)}
              />
              <span className="imp-t">
                <b>{value === 'app' ? m.starter_app() : m.starter_none()}</b>
                {value === 'app' ? <small>{m.starter_recommended()}</small> : null}
              </span>
              <span className="imp-d">
                {value === 'app' ? m.starter_app_detail() : m.starter_none_detail()}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <DatabaseField tools={tools} stack={stack} value={database} onChange={setDatabase} />
      <div className="project-plan">
        <p>{m.project_plan_intro()}</p>
        <ul>
          <li>{m.project_plan_repository({ name: slug || '…' })}</li>
          {starter === 'app' ? <li>{m.project_plan_starter()}</li> : null}
          <li>{m.project_plan_branches()}</li>
          <li>{m.project_plan_databases()}</li>
          {ready.length ? <li>{m.stack_new_tools({ names: names(ready) })}</li> : null}
        </ul>
        {missing.length ? (
          <p>
            {m.stack_new_missing({ names: names(missing) })}{' '}
            <a className="lnk" href="/connections?tab=stack">
              {m.stack_open()}
            </a>
          </p>
        ) : null}
      </div>
    </>
  );
}
