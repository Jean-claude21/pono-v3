import { createFileRoute } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import type { AdminAccountsResponse } from '@pono/contracts';
import { requireAdmin } from '@/account/guards.ts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { Shell } from '@/shell/Shell.tsx';

const listAccounts = createServerFn({ method: 'GET' }).handler(async () => {
  const response = await fetch(
    `${process.env.PONO_API_URL ?? 'http://127.0.0.1:8787'}/v1/admin/accounts`,
    { headers: { cookie: getRequestHeader('cookie') ?? '' } },
  );
  if (!response.ok) throw new Error(`admin accounts: ${response.status}`);
  return ((await response.json()) as AdminAccountsResponse).accounts;
});

export const Route = createFileRoute('/admin')({
  beforeLoad: ({ context }) => ({ viewer: requireAdmin(context.viewer) }),
  loader: () => listAccounts(),
  head: () => ({ meta: [{ title: `${m.nav_admin()} · ${m.meta_title()}` }] }),
  component: Admin,
});

const ROLE = { member: m.role_member, admin: m.role_admin } as const;

function Admin() {
  const { viewer } = Route.useRouteContext();
  const accounts = Route.useLoaderData();
  const date = new Intl.DateTimeFormat(getLocale(), { dateStyle: 'medium' });
  return (
    <Shell title={m.nav_admin()} current="/admin" viewer={viewer}>
      <div className="thread">
        <div className="col">
          <p className="msg">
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
        </div>
      </div>
    </Shell>
  );
}
