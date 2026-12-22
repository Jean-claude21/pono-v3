import { describe, expect, it } from 'vitest';
import { neonAgent } from './agent.ts';

describe('what an agent reads at Neon (038f)', () => {
  const scope = { place: 'org', database: 'mine' };
  const other = { project_id: 'theirs', projectId: 'theirs', branch_id: 'br', sql: 'drop table x' };

  it('always asks for the database of the project, whatever the agent sends (C2)', () => {
    for (const tool of neonAgent.tools.filter((t) => t.needs)) {
      const call = tool.remote({ ...other, table: 'orders', check: 'locks' }, scope)!;
      expect(call.arguments, tool.name).toMatchObject({ project_id: 'mine' });
      expect(JSON.stringify(call)).not.toMatch(/theirs|drop|"br"/);
    }
  });

  it('never asks for a password, a query of its own or a change (C3)', () => {
    const asked = neonAgent.tools.map(
      (t) => t.remote({ table: 't', check: 'locks', query: 'q', slug: 's' }, scope)!.name,
    );
    expect(asked).toEqual([
      'get_database_tables',
      'describe_table_schema',
      'inspect_database',
      'search_docs',
      'get_doc',
    ]);
  });

  it('refuses a missing or unknown argument', () => {
    const by = (name: string) => neonAgent.tools.find((t) => t.name === name)!;
    expect(by('database_table').remote({}, scope)).toBeNull();
    expect(by('database_inspect').remote({ check: 'everything' }, scope)).toBeNull();
    expect(by('database_docs_page').remote({ slug: 4 }, scope)).toBeNull();
  });
});
