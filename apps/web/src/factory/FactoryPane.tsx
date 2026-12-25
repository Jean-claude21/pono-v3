import { useEffect, useMemo, useRef } from 'react';
import { Icon } from '@pono/design';
import * as m from '@/paraglide/messages.js';
import { CHECK_NAME } from '@/specs/Steps.tsx';
import { Drawing } from './Drawing.tsx';
import { tall, wide } from './layout.ts';
import { Setting } from './Setting.tsx';
import { STATIONS, type Agent } from './stations.ts';
import { useFactory } from './useFactory.ts';

const MODEL: Record<string, { name: () => string; note: () => string }> = {
  quick: { name: m.check_model_quick, note: m.check_model_quick_note },
  site: { name: m.check_model_site, note: m.check_model_site_note },
  app: { name: m.check_model_app, note: m.check_model_app_note },
  critical: { name: m.check_model_critical, note: m.check_model_critical_note },
};

/**
 * The factory of a project (spec 056): the road of a request, drawn, and the setting of the station
 * chosen beside it, over it on a smaller screen. The address keeps the station that is open.
 */
export function FactoryPane({
  slug,
  on,
  station,
  onStation,
  agents,
  onAgents,
}: Readonly<{
  slug: string;
  on: boolean;
  station: string | undefined;
  onStation: (id: string | null) => void;
  agents: readonly Agent[];
  /** The agent that starts changed: the other tabs offer it first. */
  onAgents: () => void;
}>) {
  const factory = useFactory(slug, on);
  const { read, problem } = factory;
  const root = useRef<HTMLDivElement>(null);
  const shut = useRef<HTMLButtonElement>(null);
  const ids = read?.steps.steps.map((s) => s.id).join(' ') ?? '';
  const layouts = useMemo(() => {
    const checks = ids.split(' ').filter(Boolean);
    return checks.length ? [wide(checks), tall(checks)] : [];
  }, [ids]);

  const known = station !== undefined && layouts[0]?.at[station] !== undefined;
  const current = known ? station : 'tests';

  // Over the drawing, the setting takes the keyboard, and gives it back when it closes.
  function pick(id: string) {
    onStation(id);
    requestAnimationFrame(() => shut.current?.offsetParent && shut.current.focus());
  }
  function close() {
    onStation(null);
    requestAnimationFrame(() => {
      for (const node of root.current?.querySelectorAll<SVGGElement>(
        `[data-station="${current}"]`,
      ) ?? [])
        if (node.getClientRects().length) node.focus();
    });
  }
  useEffect(() => {
    if (!on || !known) return;
    const key = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && shut.current?.offsetParent) close();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  if (!read || !layouts.length)
    return (
      <p className="box pg-empty" role="status">
        {factory.failed ? m.error_network() : m.tools_loading()}
      </p>
    );
  const { model, models } = read.steps;
  const name =
    current === 'yes_plan' || current === 'yes_live'
      ? STATIONS[current]!.sub()
      : (STATIONS[current]?.name() ?? CHECK_NAME[current]?.() ?? current);
  const low = (layouts[0]!.at[current]?.[1] ?? 0) <= 300;
  return (
    <div className="fac-p" ref={root} aria-busy={factory.saving}>
      <div className="fac-h">
        <label className="kfil">
          <span>{m.check_model()}</span>
          <select
            className="sel"
            value={model ?? ''}
            aria-describedby="factory-model"
            onChange={(event) => void factory.setSteps({ model: event.target.value })}
          >
            {model ? null : <option value="">{m.check_model_own()}</option>}
            {models.map(({ id }) => (
              <option key={id} value={id}>
                {MODEL[id]?.name() ?? id}
              </option>
            ))}
          </select>
        </label>
        <p id="factory-model">{model ? MODEL[model]?.note() : m.factory_own_note()}</p>
      </div>
      {problem ? (
        <p className="err" role="alert">
          <Icon name="i-alert" />
          <span>
            {problem === 'checks_not_written' ? m.check_not_written() : m.autonomy_error()}
          </span>
        </p>
      ) : null}
      <div className="fac-g">
        <div
          className="fac-d"
          onClick={(event) => {
            // Beside the stations, as beside any panel laid over a page: it closes.
            if (known && shut.current?.offsetParent && !(event.target as Element).closest('.nd'))
              onStation(null);
          }}
        >
          {layouts.map((layout) => (
            <Drawing
              key={layout.tall ? 'tall' : 'wide'}
              layout={layout}
              read={read}
              agents={agents}
              current={current}
              onSelect={pick}
            />
          ))}
        </div>
        <section
          className={`box fac-s${known ? ' is-open' : ''}${low ? ' is-low' : ''}`}
          aria-labelledby="factory-station"
        >
          <header className="box-h">
            <h2 id="factory-station">{name}</h2>
            <button
              ref={shut}
              type="button"
              className="kx fac-x"
              aria-label={m.factory_close()}
              onClick={close}
            >
              <Icon name="i-x" />
            </button>
          </header>
          <div className="box-b fac-b">
            <Setting
              key={current}
              slug={slug}
              id={current}
              name={name}
              read={read}
              agents={agents}
              factory={factory}
              onAgents={onAgents}
            />
          </div>
        </section>
      </div>
      <p className="fixed">
        <Icon name="i-shield" />
        <span>
          {m.factory_always()} {m.check_always()} {m.check_intro()}
        </span>
      </p>
    </div>
  );
}
