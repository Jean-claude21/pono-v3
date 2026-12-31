import { Icon, type IconName } from '@pono/design';
import type { ProjectsResponse } from '@pono/contracts';
import type { Card } from '@/board/labels.ts';
import * as m from '@/paraglide/messages.js';
import { STATE_LABEL, stateClass } from '@/projects/labels.ts';
import { hueOf, Tile } from '@/shell/Tile.tsx';
import { decisionTitle, isUrgent, type Decision } from './waiting.ts';

const FEW = 6;
type Project = ProjectsResponse['projects'][number];

/** Broken now: something the person has to look at. */
const BROKEN: readonly Decision['kind'][] = ['stuck', 'release', 'signal'];

/** « 005 “Its title” » as the title alone: the number is a detail for whoever asks for it. */
function Title({ of }: Readonly<{ of: Decision }>) {
  const text = decisionTitle(of);
  const [, number, title] = /^(\d{3,}) [«“][\s\u00a0]?(.+?)[\s\u00a0]?[»”]$/.exec(text) ?? [];
  return (
    <b>
      {number ? <span className="num tech">{number} </span> : null}
      {title ?? text}
    </b>
  );
}

function Stat({
  icon,
  tone,
  label,
  count,
  note,
}: Readonly<{ icon: IconName; tone: string; label: string; count: number; note: string }>) {
  return (
    <div>
      <dt>
        <span className={count ? `c ${tone}` : undefined}>
          <Icon name={icon} />
        </span>
        {label}
      </dt>
      <dd>
        {count}
        <small>{count ? note : m.home_stat_nothing()}</small>
      </dd>
    </div>
  );
}

const inProjects = (slugs: readonly string[]) => {
  const count = new Set(slugs).size;
  return count === 1 ? m.home_stat_in_one() : m.home_stat_in({ count: String(count) });
};

function ProjectLine({
  project,
  cards,
  waits,
}: Readonly<{ project: Project; cards: readonly Card[]; waits: number }>) {
  const specs = cards.filter((c) => c.specId);
  const done = specs.filter((c) => c.lane === 'done' || c.lane === 'effect').length;
  const doing = cards.some((c) => c.lane === 'doing');
  return (
    <a className={hueOf(project.slug)} href={`/projects/${project.slug}`}>
      <Tile slug={project.slug} name={project.name} />
      <div>
        <b>{project.name}</b>
        {project.idea ? <small className="one">{project.idea}</small> : null}
      </div>
      <div className="fig">
        {specs.length ? (
          <>
            <span>{m.home_progress({ done: String(done), total: String(specs.length) })}</span>
            <span className="bar" aria-hidden="true">
              <i style={{ width: `${Math.round((done / specs.length) * 100)}%` }} />
            </span>
          </>
        ) : (
          <span>{m.home_no_work()}</span>
        )}
      </div>
      {project.state !== 'ready' ? (
        <span className={stateClass(project.state)}>
          <i aria-hidden="true" />
          {STATE_LABEL[project.state]()}
        </span>
      ) : waits ? (
        <span className="state wait">
          <i aria-hidden="true" />
          {m.projects_to_decide({ count: String(waits) })}
        </span>
      ) : doing ? (
        <span className="state run">
          <i aria-hidden="true" />
          {m.board_lane_doing()}
        </span>
      ) : (
        <span className="state ok">
          <i aria-hidden="true" />
          {STATE_LABEL.ready()}
        </span>
      )}
    </a>
  );
}

/** The person's day in one look (071): what waits for them, what moves, and each project. */
export function Today({
  projects,
  cards,
  decisions,
  onAll,
}: Readonly<{
  projects: readonly Project[];
  cards: readonly Card[];
  decisions: readonly Decision[];
  /** Shows « À décider » whole. */
  onAll: () => void;
}>) {
  const doing = cards.filter((c) => c.lane === 'doing');
  const measured = cards.filter((c) => c.measuring);
  const broken = decisions.filter((d) => BROKEN.includes(d.kind));
  const names = [...new Set(decisions.map((d) => d.project.name))];
  const first = [...decisions].sort((a, b) => Number(isUrgent(b)) - Number(isUrgent(a)));
  return (
    <>
      <header className="hi">
        <div>
          <h2>{m.home_hello()}</h2>
          <p>
            {!decisions.length
              ? m.home_hello_none()
              : decisions.length === 1
                ? m.home_hello_one({ name: names[0]! })
                : m.home_hello_some({ count: String(decisions.length) })}
          </p>
        </div>
        <a className="btn pri" href="/projects/new">
          <Icon name="i-plus" />
          {m.projects_new()}
        </a>
      </header>
      <dl className="stats">
        <Stat
          icon="i-bell"
          tone="wait"
          label={m.home_stat_decide()}
          count={decisions.length}
          note={inProjects(decisions.map((d) => d.project.slug))}
        />
        <Stat
          icon="i-clock"
          tone="run"
          label={m.home_stat_doing()}
          count={doing.length}
          note={m.home_stat_alone()}
        />
        <Stat
          icon="i-eye"
          tone="ok"
          label={m.home_stat_measure()}
          count={measured.length}
          note={m.home_stat_online()}
        />
        <Stat
          icon="i-alert"
          tone="bad"
          label={m.home_stat_down()}
          count={broken.length}
          note={m.home_stat_failing()}
        />
      </dl>
      {first.length ? (
        <section className="box" aria-labelledby="today-decide">
          <header className="box-h">
            <h2 id="today-decide">{m.home_stat_decide()}</h2>
            <span className="sp" />
            {first.length > FEW ? (
              <button type="button" className="btn ghost" onClick={onAll}>
                {m.board_more({ count: String(first.length - FEW) })}
              </button>
            ) : null}
          </header>
          <ul className="rowz todo">
            {first.slice(0, FEW).map((d) => (
              <li key={`${d.kind}-${d.path}-${d.subject}`}>
                <div>
                  <Title of={d} />
                  <span className={`kp ${hueOf(d.project.slug)}`}>
                    <i aria-hidden="true" />
                    {d.project.name}
                  </span>
                </div>
                <a
                  className="btn"
                  href={d.path}
                  aria-label={m.home_open({ title: decisionTitle(d) })}
                >
                  {m.home_see()}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section className="box" aria-labelledby="today-projects">
        <header className="box-h">
          <h2 id="today-projects">{m.home_projects()}</h2>
        </header>
        <div className="rowz prj">
          {projects.map((project) => (
            <ProjectLine
              key={project.slug}
              project={project}
              cards={cards.filter((c) => c.project.slug === project.slug)}
              waits={decisions.filter((d) => d.project.slug === project.slug).length}
            />
          ))}
        </div>
      </section>
    </>
  );
}
