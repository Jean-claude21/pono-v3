/** What an agent may read at Neon, through Pono (spec 038f): one database, or public pages. */
type Scope = { place: string | null; database: string | null };
type Args = Record<string, unknown>;

const text = (value: unknown, max: number) =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
const schema = (properties: Record<string, unknown> = {}, required: string[] = []) => ({
  type: 'object',
  properties,
  required,
});
/** Those that need no extension: a database has none of the others by default. */
const CHECKS = [
  'table-sizes',
  'index-sizes',
  'unused-indexes',
  'seq-scans',
  'long-running-queries',
  'locks',
  'bloat',
];
const WHERE = "the project's staging database, main branch (your own branch is in DATABASE_URL)";

export const neonAgent = {
  address: 'https://mcp.neon.tech/mcp',
  tools: [
    {
      name: 'database_tables',
      reads: 'tables',
      needs: 'database' as const,
      description: `Lists the tables of ${WHERE}. Read only.`,
      inputSchema: schema(),
      remote: (_args: Args, { database }: Scope) => ({
        name: 'get_database_tables',
        arguments: { project_id: database },
      }),
    },
    {
      name: 'database_table',
      reads: 'tables',
      needs: 'database' as const,
      description: `Columns, indexes, constraints and size of one table of ${WHERE}. Read only.`,
      inputSchema: schema({ table: { type: 'string', description: 'Such as public.orders.' } }, [
        'table',
      ]),
      remote: (args: Args, { database }: Scope) => {
        const table = text(args.table, 200);
        return table
          ? {
              name: 'describe_table_schema',
              arguments: { project_id: database, table_name: table },
            }
          : null;
      },
    },
    {
      name: 'database_inspect',
      reads: 'health',
      needs: 'database' as const,
      description: `One diagnostic of ${WHERE}. Read only.`,
      inputSchema: schema({ check: { type: 'string', enum: CHECKS } }, ['check']),
      remote: (args: Args, { database }: Scope) =>
        CHECKS.includes(String(args.check))
          ? { name: 'inspect_database', arguments: { project_id: database, check: args.check } }
          : null,
    },
    {
      name: 'database_docs_search',
      reads: 'docs',
      description: "Searches Neon's documentation; database_docs_page reads a result.",
      inputSchema: schema({ query: { type: 'string' } }, ['query']),
      remote: (args: Args) => {
        const query = text(args.query, 300);
        return query ? { name: 'search_docs', arguments: { query, limit: 6 } } : null;
      },
    },
    {
      name: 'database_docs_page',
      reads: 'docs',
      description: "Reads one page of Neon's documentation, by the slug database_docs_search gave.",
      inputSchema: schema({ slug: { type: 'string' } }, ['slug']),
      remote: (args: Args) => {
        const slug = text(args.slug, 200);
        return slug ? { name: 'get_doc', arguments: { slug } } : null;
      },
    },
  ],
};
