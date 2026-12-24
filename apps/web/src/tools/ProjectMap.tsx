import { Fragment, useEffect, useState } from 'react';
import { Icon, type IconName } from '@pono/design';
import type { MapBlock, MapResponse } from '@pono/contracts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { CATEGORY_LABEL } from './labels.ts';
import { ToolLogo } from './ToolLogo.tsx';

type Stage = MapResponse['stages'][number]['key'];

/** Each place, the way out of it, and where to go when it is empty. */
const PLACE: Record<
  Stage,
  { title: () => string; next: () => string; empty: () => string; link?: () => string }
> = {
  build: { title: m.map_build, next: m.map_to_test, empty: m.map_build_empty },
  test: {
    title: m.map_test,
    next: m.map_to_online,
    empty: m.map_test_empty,
    link: m.map_go_publish,
  },
  online: { title: m.map_online, next: m.map_to_watch, empty: m.map_online_empty },
  watch: { title: m.map_watch, next: m.map_to_build, empty: m.map_watch_empty },
};
const ROLE: Record<Exclude<MapBlock['role'], 'tool'>, { label: () => string; icon: IconName }> = {
  agent: { label: m.map_role_agent, icon: 'i-spark' },
  code: { label: m.tool_code, icon: 'i-box' },
  checks: { label: m.map_role_checks, icon: 'i-check' },
  site: { label: m.tool_hosting, icon: 'i-store' },
  database: { label: m.tool_database, icon: 'i-box' },
  domain: { label: m.map_role_domain, icon: 'i-pin' },
  service: { label: m.map_role_service, icon: 'i-plug' },
  pono: { label: m.map_role_pono, icon: 'i-eye' },
  loop: { label: m.map_role_loop, icon: 'i-clock' },
  goal: { label: m.map_role_goal, icon: 'i-chart' },
};

/** What the project is really made of, going round (spec 044). */
export function ProjectMap({ slug, on }: Readonly<{ slug: string; on: boolean }>) {
  const [map, setMap] = useState<MapResponse | null>(null);
  const [failed, setFailed] = useState(false);
  // Read again each time it is opened: what it draws is set elsewhere.
  useEffect(() => {
    if (!on) return;
    let here = true;
    void fetch(`/v1/projects/${slug}/map`, { credentials: 'same-origin' })
      .then(async (r) => (r.ok ? ((await r.json()) as MapResponse) : null))
      .catch(() => null)
      .then((read) => {
        if (!here) return;
        setFailed(!read);
        if (read) setMap(read);
      });
    return () => {
      here = false;
    };
  }, [slug, on]);

  if (!map)
    return (
      <p className="box pg-empty" role="status">
        {failed ? m.error_network() : m.tools_loading()}
      </p>
    );
  return (
    <ol className="map">
      {map.stages.map(({ key, blocks }) => {
        const place = PLACE[key];
        const hasSite = blocks.some((b) => b.role === 'site');
        return (
          <Fragment key={key}>
            <li className={`box map-${key}`}>
              <header className="box-h">
                <h2>{place.title()}</h2>
              </header>
              {blocks.length ? (
                <ul className="map-l">
                  {blocks.map((block) => (
                    <Block key={block.id} slug={slug} stage={key} block={block} />
                  ))}
                </ul>
              ) : null}
              {/* A database alone is there, and still nobody can open anything. */}
              {(key === 'test' || key === 'online' ? hasSite : blocks.length) ? null : (
                <p className="map-e">
                  {place.empty()}{' '}
                  {place.link ? (
                    <a className="lnk" href={`/projects/${slug}?tab=publish`}>
                      {place.link()}
                    </a>
                  ) : null}
                </p>
              )}
            </li>
            <li className={`map-a map-from-${key}`}>
              <span>
                {place.next()}
                {key === 'watch' ? <em>{m.map_again()}</em> : null}
              </span>
              <i aria-hidden="true" />
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}

function stateText(block: MapBlock, stage: Stage): string | null {
  switch (block.state) {
    case 'used':
      return null;
    case 'paused':
      return m.map_paused();
    case 'problem':
      return block.role === 'loop' || block.role === 'goal'
        ? m.map_problem_reads()
        : m.map_problem_account();
    case 'next':
      if (block.role === 'domain') return m.map_next_domain();
      return stage === 'test' ? m.map_next_test() : m.map_next_online();
  }
}

function Block({ slug, stage, block }: Readonly<{ slug: string; stage: Stage; block: MapBlock }>) {
  const lang = getLocale();
  const role = block.role === 'tool' ? null : ROLE[block.role];
  const what = role ? role.label() : CATEGORY_LABEL[block.category!]();
  const name = block.name?.[lang] ?? what;
  const state = stateText(block, stage);
  // An account to look at is repaired where it is linked, not at the tool.
  const broken = block.state === 'problem' && block.role !== 'loop' && block.role !== 'goal';
  const url = broken
    ? '/connections?tab=tools'
    : block.url?.startsWith('?')
      ? `/projects/${slug}${block.url}`
      : block.url;
  const outside = url?.startsWith('http');
  const facts = [
    block.name ? what : null,
    block.via,
    block.atPono ? m.map_at_pono() : block.account ? m.map_account({ name: block.account }) : null,
    block.reads ? m.map_reads({ name: block.reads[lang] }) : null,
  ].filter(Boolean);
  return (
    <li>
      {block.kind ? (
        <ToolLogo kind={block.kind} />
      ) : (
        <span className="agent-logo" aria-hidden="true">
          <Icon name={role?.icon ?? 'i-plug'} />
        </span>
      )}
      <span className="map-t">
        {url ? (
          <a href={url} {...(outside ? { target: '_blank', rel: 'noreferrer' } : {})}>
            {name}
          </a>
        ) : (
          <b>{name}</b>
        )}
        {facts.length ? <small>{facts.join(' · ')}</small> : null}
        {state ? (
          <span
            className={
              block.state === 'problem'
                ? 'state bad'
                : block.state === 'next'
                  ? 'state wait'
                  : 'state idle'
            }
          >
            <i aria-hidden="true" />
            {state}
          </span>
        ) : null}
      </span>
    </li>
  );
}
