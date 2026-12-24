import type { MapBlock, MapResponse } from '@pono/contracts';

/** What Pono knows of a project; every block of its map comes from one of these facts (spec 044). */
export interface Facts {
  agents: readonly { agent: string; name: string }[];
  repository: { kind: string; name: string; url: string } | null;
  /** The checks run on each delivery. */
  checks: boolean;
  sites: readonly {
    stage: Stage;
    kind: string;
    name: string;
    account: string;
    address: string;
    problem: string | null;
    since: Date;
  }[];
  databases: readonly {
    stage: Stage;
    owner: 'person' | 'pono';
    account: string | null;
    page: string | null;
  }[];
  domain: { name: string; inService: boolean } | null;
  tools: readonly {
    category: NonNullable<MapBlock['category']>;
    kind: string;
    name: string;
    account: string;
    page: string | null;
    problem: string | null;
    modes?: readonly ('test' | 'live')[];
    chosenAt: Date;
  }[];
  /** The services the application calls with a key given by the person. */
  services: readonly { scope: 'development' | 'production'; host: string; updatedAt: Date }[];
  loops: readonly { id: string; measure: string; phrase: Both; paused: boolean }[];
  goal: { id: string; measure: string; phrase: Both } | null;
}
type Stage = 'staging' | 'production';
type Both = { fr: string; en: string };

/** Where a category of tool works. One that is not listed serves the application online. */
const PLACE: Partial<Record<string, readonly ('test' | 'online' | 'watch')[]>> = {
  // The site and the databases have their own facts: what is chosen is only said until it serves.
  hosting: [],
  database: [],
  email: ['test', 'online'],
  payment: ['test', 'online'],
  errors: ['watch'],
  audience: ['watch'],
};
const both = (said: string): Both => ({ fr: said, en: said });

const block = (of: Pick<MapBlock, 'id' | 'role'> & Partial<MapBlock>): MapBlock => ({
  category: null,
  kind: null,
  name: null,
  via: null,
  account: null,
  atPono: false,
  state: 'used',
  reads: null,
  url: null,
  ...of,
});

export function mapOf(facts: Facts): MapResponse {
  const served = (stage: Stage) => facts.sites.find((s) => s.stage === stage);
  /** Given after the version that answers was put there: it serves from the next one on. */
  const since = (at: Date, stage: Stage) => {
    const site = served(stage);
    return site && at <= site.since ? 'used' : 'next';
  };
  const toolAt = (place: 'test' | 'online' | 'watch') =>
    facts.tools
      .filter((t) => (PLACE[t.category] ?? ['online']).includes(place))
      // A tool with two keys serves a version only with the key of that version.
      .filter((t) => !t.modes?.length || t.modes.includes(place === 'test' ? 'test' : 'live'))
      .map((t) =>
        block({
          id: `${place}-${t.category}`,
          role: 'tool',
          category: t.category,
          kind: t.kind,
          name: both(t.name),
          account: t.account,
          state: t.problem
            ? 'problem'
            : since(t.chosenAt, place === 'test' ? 'staging' : 'production'),
          url: t.page,
        }),
      );
  const servicesAt = (stage: Stage) => {
    const hosts = new Map<string, Date>();
    for (const s of facts.services)
      if (s.scope === (stage === 'staging' ? 'development' : 'production'))
        hosts.set(s.host, new Date(Math.min(+s.updatedAt, +(hosts.get(s.host) ?? s.updatedAt))));
    return [...hosts].map(([host, at]) =>
      block({
        id: `${stage}-${host}`,
        role: 'service',
        name: both(host),
        state: since(at, stage),
        url: '?tab=tools&view=secrets',
      }),
    );
  };
  const siteAt = (stage: Stage): MapBlock[] => {
    const site = served(stage);
    if (site)
      return [
        block({
          id: `site-${stage}`,
          role: 'site',
          kind: site.kind,
          name: both(new URL(site.address).host),
          via: site.name,
          account: site.account,
          state: site.problem ? 'problem' : 'used',
          url: site.address,
        }),
      ];
    const chosen = facts.tools.find((t) => t.category === 'hosting');
    return chosen && stage === 'staging'
      ? [
          block({
            id: 'site-chosen',
            role: 'site',
            kind: chosen.kind,
            name: both(chosen.name),
            account: chosen.account,
            state: chosen.problem ? 'problem' : 'next',
            url: '?tab=publish',
          }),
        ]
      : [];
  };
  const databaseAt = (stage: Stage) =>
    facts.databases
      .filter((d) => d.stage === stage)
      .map((d) => {
        const tool = d.owner === 'person' && facts.tools.find((t) => t.category === 'database');
        return block({
          id: `database-${stage}`,
          role: 'database',
          ...(tool ? { kind: tool.kind, name: both(tool.name) } : {}),
          account: d.account,
          atPono: d.owner === 'pono',
          state: tool && tool.problem ? 'problem' : 'used',
          url: d.page,
        });
      });

  /** Who gives the figures a sentence reads: « source:key », or nobody any more. */
  const reads = (measure: string): Both | null => {
    const source = measure.split(':')[0];
    if (source === 'app') return { fr: 'ton application', en: 'your application' };
    if (source === 'pono') return both('Pono');
    const tool = facts.tools.find((t) => t.category === source);
    return tool ? both(tool.name) : null;
  };
  const watched = served('production')
    ? [block({ id: 'pono', role: 'pono', name: both('Pono'), url: '?tab=publish' })]
    : [];
  const sentences = [
    ...(facts.goal ? [{ ...facts.goal, role: 'goal' as const, paused: false }] : []),
    ...facts.loops.map((loop) => ({ ...loop, role: 'loop' as const })),
  ].map(({ id, role, measure, phrase, paused }) => {
    const from = reads(measure);
    return block({
      id,
      role,
      name: phrase,
      state: !from ? 'problem' : paused ? 'paused' : 'used',
      reads: from,
      url: `?tab=publish#${role}s`,
    });
  });

  return {
    stages: [
      {
        key: 'build',
        blocks: [
          ...facts.agents.map((a) =>
            block({
              id: `agent-${a.agent}`,
              role: 'agent',
              kind: a.agent,
              name: both(a.name),
              url: '/connections?tab=agents',
            }),
          ),
          ...(facts.repository
            ? [
                block({
                  id: 'code',
                  role: 'code',
                  kind: facts.repository.kind,
                  name: both(facts.repository.name),
                  url: facts.repository.url,
                }),
              ]
            : []),
          ...(facts.checks ? [block({ id: 'checks', role: 'checks' })] : []),
        ],
      },
      {
        key: 'test',
        blocks: [
          ...siteAt('staging'),
          ...databaseAt('staging'),
          ...toolAt('test'),
          ...servicesAt('staging'),
        ],
      },
      {
        key: 'online',
        blocks: [
          ...siteAt('production'),
          ...(facts.domain
            ? [
                block({
                  id: 'domain',
                  role: 'domain',
                  name: both(facts.domain.name),
                  state: facts.domain.inService ? 'used' : 'next',
                  url: facts.domain.inService ? `https://${facts.domain.name}` : '?tab=publish',
                }),
              ]
            : []),
          ...databaseAt('production'),
          ...toolAt('online'),
          ...servicesAt('production'),
        ],
      },
      { key: 'watch', blocks: [...watched, ...toolAt('watch'), ...sentences] },
    ],
  };
}
