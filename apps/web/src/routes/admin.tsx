import { zone } from '@/shell/zone.ts';
import { createFileRoute } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import type {
  AdminAccountsResponse,
  AdminBenchResponse,
  AdminHelpResponse,
  AdminMonitoringResponse,
} from '@pono/contracts';
import { HelpList } from '@/admin/HelpList.tsx';
import { BenchCard } from '@/admin/BenchCard.tsx';
import { requireAdmin } from '@/account/guards.ts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { Shell } from '@/shell/Shell.tsx';
import { Pane, pageSearch, tabOf, type PageTab } from '@/shell/Tabs.tsx';
import { usePageSearch } from '@/shell/usePageSearch.ts';

const API = () => process.env.PONO_API_URL ?? 'http://127.0.0.1:8787';

const loadAdmin = createServerFn({ method: 'GET' }).handler(async () => {
  const headers = { cookie: getRequestHeader('cookie') ?? '' };
  const [accounts, monitoring, bench, help] = await Promise.all([
    fetch(`${API()}/v1/admin/accounts`, { headers }),
    fetch(`${API()}/v1/admin/monitoring`, { headers }),
    fetch(`${API()}/v1/admin/bench`, { headers }),
    fetch(`${API()}/v1/admin/help`, { headers }),
  ]);
  if (!accounts.ok) throw new Error(`admin accounts: ${accounts.status}`);
  if (!monitoring.ok) throw new Error(`admin monitoring: ${monitoring.status}`);
  if (!help.ok) throw new Error(`admin help: ${help.status}`);
  return {
    help: (await help.json()) as AdminHelpResponse,
    accounts: ((await accounts.json()) as AdminAccountsResponse).accounts,
    monitoring: (await monitoring.json()) as AdminMonitoringResponse,
    // The bench exists only where agents can build (spec 024).
    bench: bench.ok ? ((await bench.json()) as AdminBenchResponse) : null,
  };
});

export const Route = createFileRoute('/admin')({
  validateSearch: pageSearch,
  beforeLoad: ({ context }) => ({ viewer: requireAdmin(context.viewer) }),
  loader: () => loadAdmin(),
  head: () => ({ meta: [{ title: `${m.nav_admin()} · ${m.meta_title()}` }] }),
  component: Admin,
});

const ROLE = { member: m.role_member, admin: m.role_admin } as const;
const CHECK = {
  database: m.admin_health_database,
  sandbox_host: m.admin_health_sandbox_host,
  code_host: m.admin_health_code_host,
  database_host: m.admin_health_database_host,
} as const;
const STEP: Record<string, () => string> = {
  database_production: m.admin_step_database_production,
  database_staging: m.admin_step_database_staging,
};

function Admin() {
  const { viewer } = Route.useRouteContext();
  const { accounts, monitoring, bench, help } = Route.useLoaderData();
  const at = usePageSearch(Route.useSearch());
  const locale = getLocale();
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: zone() });
  const moment = new Intl.DateTimeFormat(locale, {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: zone(),
  });
  const usd = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' });
  const cents = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 4,
  });
  // Below a cent, four decimals: a short trial must not read as free.
  const dollars = (micros: number) =>
    (Math.sign(micros) === 1 && Math.floor(micros / 10_000) === 0 ? cents : usd).format(
      micros / 1_000_000,
    );
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const { costs } = monitoring;
  const items: PageTab[] = [
    { key: 'health', label: m.admin_tab_health(), count: monitoring.incidents.length },
    { key: 'help', label: m.admin_tab_help(), count: help.requests.length },
    ...(bench ? [{ key: 'quality', label: m.admin_tab_quality() }] : []),
    { key: 'costs', label: m.admin_tab_costs() },
    { key: 'accounts', label: m.admin_accounts(), count: accounts.length },
  ];
  const tab = tabOf(at.tab, items);
  return (
    <Shell
      title={m.nav_admin()}
      current="/admin"
      viewer={viewer}
      tabs={{ items, current: tab, onSelect: (key) => at.go({ tab: key }) }}
    >
      <Pane on={tab === 'health'}>
        <section aria-labelledby="admin-health">
          <p className="msg" id="admin-health">
            <b>{m.admin_health()}</b> · <span className="muted">{m.admin_health_note()}</span>
          </p>
          <ul className="facts health">
            {monitoring.health.map((h) => (
              <li key={h.name}>
                <span className={`ci ${h.ok ? 'is-success' : 'is-failure'}`}>
                  <i aria-hidden="true" />
                  <b>{CHECK[h.name]()}</b>
                </span>
                <span className="num">
                  {h.ok
                    ? m.admin_health_ok({ ms: String(h.ms) })
                    : m.admin_health_down({ ms: String(h.ms) })}
                </span>
                {h.detail ? <span className="muted">{h.detail}</span> : null}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="admin-incidents">
          <p className="msg" id="admin-incidents">
            <b>{m.admin_incidents()}</b> ·{' '}
            <span className="num">{monitoring.incidents.length}</span>
          </p>
          {monitoring.incidents.length === 0 ? (
            <p className="done">{m.admin_incidents_none()}</p>
          ) : (
            <div className="poster">
              <table>
                <thead>
                  <tr>
                    <th>{m.admin_col_kind()}</th>
                    <th>{m.admin_col_code()}</th>
                    <th>{m.admin_col_count()}</th>
                    <th>{m.admin_col_last()}</th>
                    <th>{m.admin_col_sample()}</th>
                  </tr>
                </thead>
                <tbody>
                  {monitoring.incidents.map((i) => (
                    <tr key={`${i.kind}:${i.code}`}>
                      <td>{i.kind}</td>
                      <td className="mono">{i.code}</td>
                      <td className="num">{i.count}</td>
                      <td className="num">{moment.format(new Date(i.lastAt))}</td>
                      <td className="sample">{i.sample || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </Pane>
      <Pane on={tab === 'help'}>
        <HelpList requests={help.requests} />
      </Pane>
      {bench ? (
        <Pane on={tab === 'quality'}>
          <BenchCard bench={bench} />
        </Pane>
      ) : null}
      <Pane on={tab === 'costs'}>
        <div className="g-2">
          <section aria-labelledby="admin-costs">
            <p className="msg" id="admin-costs">
              <b>{m.admin_costs()}</b>
              {costs.available ? (
                <>
                  {' · '}
                  <span className="num">
                    {m.admin_costs_total({
                      total: dollars(costs.totalMicros),
                      cap: dollars(costs.capMicros),
                    })}
                  </span>
                </>
              ) : null}
            </p>
            {costs.available ? (
              <>
                <div className="cap" aria-hidden="true">
                  <i
                    className={costs.totalMicros >= costs.capMicros * 0.8 ? 'is-high' : undefined}
                    style={{
                      width: `${Math.min(100, (costs.totalMicros / (costs.capMicros || 1)) * 100)}%`,
                    }}
                  />
                </div>
                <div className="poster">
                  <table>
                    <thead>
                      <tr>
                        <th>{m.admin_col_project()}</th>
                        <th>{m.admin_col_person()}</th>
                        <th>{m.admin_col_spend()}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {costs.byProject.map((p) => (
                        <tr key={`${p.login}/${p.projectSlug}`}>
                          <td>{p.projectSlug}</td>
                          <td>{p.login}</td>
                          <td className="num">{dollars(p.micros)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {costs.unknownMicros > 0 ? (
                  <p className="done spaced">
                    {m.admin_costs_unknown({ amount: dollars(costs.unknownMicros) })}
                  </p>
                ) : null}
              </>
            ) : (
              <p className="done">{m.admin_costs_unavailable()}</p>
            )}
          </section>
          {monitoring.databases.length > 0 ? (
            <section aria-label={m.admin_databases()}>
              <p className="msg">
                <b>{m.admin_databases()}</b>
              </p>
              <div className="poster">
                <table>
                  <thead>
                    <tr>
                      <th>{m.admin_col_project()}</th>
                      <th>{m.admin_col_step()}</th>
                      <th>{m.admin_col_compute()}</th>
                      <th>{m.admin_col_storage()}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {monitoring.databases.map((d) => (
                      <tr key={`${d.projectSlug}/${d.step}`}>
                        <td>{d.projectSlug}</td>
                        <td>{STEP[d.step]?.() ?? d.step}</td>
                        <td className="num">
                          {d.computeHours === null ? '—' : decimal.format(d.computeHours)}
                        </td>
                        <td className="num">
                          {d.storageGb === null ? '—' : decimal.format(d.storageGb)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          <section aria-labelledby="admin-minutes">
            <p className="msg" id="admin-minutes">
              <b>{m.admin_minutes()}</b>
            </p>
            <div className="poster">
              <table>
                <thead>
                  <tr>
                    <th>{m.admin_col_person()}</th>
                    <th>{m.admin_col_minutes()}</th>
                    <th>{m.admin_col_works()}</th>
                  </tr>
                </thead>
                <tbody>
                  {monitoring.minutes.map((p) => (
                    <tr key={p.login}>
                      <td>{p.login}</td>
                      <td className="num">{p.minutes}</td>
                      <td className="num">{p.works}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </Pane>
      <Pane on={tab === 'accounts'}>
        <section aria-labelledby="admin-accounts">
          <p className="msg" id="admin-accounts">
            <b>{m.admin_accounts()}</b> · <span className="num">{accounts.length}</span>
          </p>
          <div className="poster">
            <table>
              <thead>
                <tr>
                  <th>{m.admin_col_login()}</th>
                  <th>{m.admin_col_name()}</th>
                  <th>{m.admin_col_email()}</th>
                  <th>{m.admin_col_role()}</th>
                  <th>{m.admin_col_created()}</th>
                  <th>{m.admin_col_terms()}</th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((account) => (
                  <tr key={account.id}>
                    <td>{account.login}</td>
                    <td>{account.name ?? '—'}</td>
                    <td>{account.email ?? '—'}</td>
                    <td>{ROLE[account.role]()}</td>
                    <td className="num">{date.format(new Date(account.createdAt))}</td>
                    <td className="num">
                      {account.termsAcceptedAt
                        ? date.format(new Date(account.termsAcceptedAt))
                        : m.admin_terms_pending()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </Pane>
    </Shell>
  );
}
