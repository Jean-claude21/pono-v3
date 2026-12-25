/**
 * What a copy of the person's data holds (spec 031, D-045), written as data. Every table with an
 * `account_id` is either copied, with the columns named here, or skipped with its reason; a test
 * reads the real schema so a new table cannot be forgotten. No sealed value, hash or token is ever
 * named here.
 */
export interface CopiedTable {
  table: string;
  /** The key of this part in the copy. */
  key: string;
  columns: readonly string[];
  /** The column that orders the rows, oldest first. */
  order: string;
  /** The column that names the person, when they are not the owner of the row (spec 039). */
  by?: string;
  /** Binary columns (images): the copy says their size in bytes, never their content. */
  sizes?: readonly string[];
}

export const COPIED: readonly CopiedTable[] = [
  {
    table: 'projects',
    key: 'projects',
    order: 'created_at',
    columns: ['id', 'slug', 'name', 'idea', 'state', 'frame', 'created_at', 'updated_at'],
  },
  {
    table: 'project_resources',
    key: 'project_resources',
    order: 'done_at',
    columns: ['project_id', 'step', 'external_id', 'url', 'detail', 'done_at'],
  },
  {
    table: 'specs',
    key: 'specs',
    order: 'created_at',
    columns: [
      'id',
      'project_id',
      'number',
      'branch',
      'title',
      'request',
      'criteria',
      'tasks',
      'agent',
      'state',
      'proposed_by',
      'pr_number',
      'pr_url',
      'failure',
      'created_at',
      'updated_at',
    ],
  },
  {
    table: 'decisions',
    key: 'decisions',
    order: 'at',
    columns: ['id', 'spec_id', 'gate', 'answer', 'comment', 'actor', 'source', 'at'],
  },
  {
    table: 'verdicts',
    key: 'verdicts',
    order: 'created_at',
    columns: ['id', 'spec_id', 'work_id', 'state', 'items', 'created_at', 'updated_at'],
  },
  {
    table: 'step_runs',
    key: 'step_runs',
    order: 'created_at',
    columns: [
      'id',
      'spec_id',
      'step',
      'work_id',
      'state',
      'findings',
      'audited',
      'created_at',
      'updated_at',
    ],
  },
  {
    table: 'reviews',
    key: 'reviews',
    order: 'created_at',
    columns: [
      'id',
      'spec_id',
      'work_id',
      'state',
      'summary',
      'lessons',
      'plan_changes',
      'next_spec_id',
      'created_at',
      'updated_at',
    ],
  },
  {
    table: 'works',
    key: 'works',
    order: 'created_at',
    columns: [
      'id',
      'project_id',
      'spec_id',
      'kind',
      'agent',
      'request',
      'state',
      'failure',
      'stop_reason',
      'summary',
      'branch',
      'delivery',
      'created_at',
      'started_at',
      'ended_at',
    ],
  },
  {
    table: 'work_events',
    key: 'work_events',
    order: 'at',
    columns: ['work_id', 'seq', 'at', 'item'],
  },
  {
    table: 'captures',
    key: 'captures',
    order: 'created_at',
    columns: ['work_id', 'key', 'mime', 'created_at'],
    sizes: ['bytes'],
  },
  {
    table: 'proofs',
    key: 'proofs',
    order: 'created_at',
    columns: ['work_id', 'spec_id', 'n', 'mime', 'created_at'],
    sizes: ['bytes'],
  },
  {
    table: 'page_looks',
    key: 'page_looks',
    order: 'created_at',
    columns: ['project_id', 'spec_id', 'path', 'device', 'mime', 'merged_at', 'created_at'],
    sizes: ['bytes'],
  },
  {
    table: 'photos',
    key: 'photos',
    order: 'created_at',
    columns: ['id', 'project_id', 'description', 'mime', 'width', 'height', 'created_at'],
    sizes: ['bytes'],
  },
  {
    table: 'image_uses',
    key: 'image_uses',
    order: 'created_at',
    columns: ['project_id', 'source', 'path', 'created_at'],
  },
  {
    table: 'autonomy_settings',
    key: 'autonomy_settings',
    order: 'updated_at',
    columns: ['project_id', 'settings', 'updated_at'],
  },
  {
    table: 'step_settings',
    key: 'step_settings',
    order: 'updated_at',
    columns: ['project_id', 'levels', 'updated_at'],
  },
  {
    table: 'load_settings',
    key: 'load_settings',
    order: 'updated_at',
    columns: ['project_id', 'visitors', 'updated_at'],
  },
  {
    table: 'load_runs',
    key: 'load_runs',
    order: 'created_at',
    columns: [
      'id',
      'project_id',
      'source',
      'state',
      'failure',
      'wanted',
      'held',
      'pages',
      'rungs',
      'fix_spec',
      'created_at',
      'ended_at',
    ],
  },
  {
    table: 'app_secrets',
    key: 'app_secrets',
    order: 'created_at',
    columns: ['project_id', 'name', 'scope', 'host', 'created_at', 'updated_at'],
  },
  {
    table: 'own_skills',
    key: 'own_skills',
    order: 'created_at',
    columns: ['id', 'name', 'description', 'files', 'source', 'created_at', 'updated_at'],
  },
  {
    table: 'project_skills',
    key: 'project_skills',
    order: 'chosen_at',
    columns: ['project_id', 'skill', 'is_on', 'chosen_at'],
  },
  {
    table: 'tool_accounts',
    key: 'tool_accounts',
    order: 'created_at',
    columns: [
      'id',
      'kind',
      'label',
      'address',
      'identity',
      'places',
      'modes',
      'signed_in',
      'created_at',
    ],
  },
  {
    table: 'stack_tools',
    key: 'default_tools',
    order: 'chosen_at',
    columns: ['category', 'kind', 'tool_id', 'place', 'sender', 'chosen_at'],
  },
  {
    table: 'project_tools',
    key: 'project_tools',
    order: 'chosen_at',
    columns: ['project_id', 'category', 'tool_id', 'place', 'sender', 'agent_reads', 'chosen_at'],
  },
  {
    table: 'project_servers',
    key: 'project_servers',
    order: 'opened_at',
    columns: ['project_id', 'tool_id', 'rules', 'exceptions', 'opened_at'],
  },
  {
    table: 'tool_asks',
    key: 'tool_asks',
    order: 'asked_at',
    columns: [
      'project_id',
      'server',
      'gesture',
      'arguments',
      'reason',
      'state',
      'answer',
      'asked_at',
      'decided_at',
    ],
  },
  {
    table: 'release_sites',
    key: 'release_sites',
    order: 'created_at',
    columns: ['project_id', 'stage', 'tool_id', 'address', 'names', 'snapshot_at', 'created_at'],
  },
  {
    table: 'release_domains',
    key: 'release_domains',
    order: 'created_at',
    columns: ['project_id', 'name', 'names', 'managed_by', 'records', 'state', 'created_at'],
  },
  {
    table: 'releases',
    key: 'releases',
    order: 'created_at',
    columns: [
      'id',
      'project_id',
      'stage',
      'state',
      'commit_sha',
      'spec_ids',
      'source',
      'failure',
      'back_to',
      'domain',
      'restored_at',
      'created_at',
      'ended_at',
    ],
    sizes: ['image'],
  },
  {
    table: 'signals',
    key: 'signals',
    order: 'first_at',
    columns: [
      'id',
      'project_id',
      'kind',
      'message',
      'detail',
      'path',
      'count',
      'state',
      'returned',
      'spec_id',
      'first_at',
      'last_at',
    ],
  },
  {
    table: 'secret_requests',
    key: 'secret_requests',
    order: 'created_at',
    columns: ['project_id', 'name', 'scope', 'reason', 'host', 'source', 'created_at', 'closed_at'],
  },
  {
    table: 'calendars',
    key: 'calendars',
    order: 'created_at',
    columns: ['project_id', 'locale', 'created_at'],
  },
  {
    table: 'sandboxes',
    key: 'sandboxes',
    order: 'created_at',
    columns: ['project_id', 'state', 'network', 'created_at', 'updated_at'],
  },
  {
    table: 'sandbox_instances',
    key: 'sandbox_instances',
    order: 'created_at',
    columns: ['external_id', 'project_id', 'created_at'],
  },
  {
    table: 'branch_databases',
    key: 'branch_databases',
    order: 'created_at',
    columns: ['project_id', 'branch', 'created_at', 'removed_at'],
  },
  {
    table: 'methods',
    key: 'methods',
    order: 'created_at',
    columns: ['id', 'text', 'created_at', 'updated_at'],
  },
  {
    table: 'agent_connections',
    key: 'agents',
    order: 'connected_at',
    columns: ['agent', 'connected_at'],
  },
  {
    table: 'agent_quotas',
    key: 'agent_quotas',
    order: 'observed_at',
    columns: ['agent', 'quota_window', 'used_percent', 'resets_at', 'observed_at'],
  },
  {
    table: 'inbox_settings',
    key: 'mail_setting',
    order: 'updated_at',
    columns: ['mail', 'updated_at'],
  },
  {
    table: 'summary_settings',
    key: 'summary_setting',
    order: 'updated_at',
    columns: ['days', 'hour', 'time_zone', 'next_at', 'last_at', 'updated_at'],
  },
  { table: 'inbox_sent', key: 'mails_sent', order: 'sent_at', columns: ['key', 'sent_at'] },
  { table: 'identities', key: 'identities', order: 'provider', columns: ['provider', 'subject'] },
  {
    table: 'sessions',
    key: 'sessions',
    order: 'created_at',
    columns: ['created_at', 'expires_at'],
  },
  {
    table: 'oauth_grants',
    key: 'assistants',
    order: 'created_at',
    columns: ['id', 'client_id', 'created_at', 'last_used_at', 'revoked_at'],
  },
  {
    table: 'bench_runs',
    key: 'bench_runs',
    order: 'created_at',
    columns: ['id', 'fingerprint', 'state', 'created_at', 'ended_at'],
  },
  {
    table: 'bench_entries',
    key: 'bench_entries',
    order: 'created_at',
    columns: [
      'id',
      'run_id',
      'reference',
      'project_slug',
      'spec_id',
      'state',
      'failure',
      'letters',
      'scores',
      'previous_scores',
      'better',
      'going_down',
      'created_at',
      'judged_at',
    ],
  },
  {
    table: 'project_help',
    key: 'project_help',
    order: 'asked_at',
    columns: [
      'project_id',
      'reason',
      'asked_at',
      'expires_at',
      'closed_at',
      'answer',
      'answered_at',
      'answered_by',
    ],
  },
  {
    table: 'project_invites',
    key: 'project_invites',
    order: 'created_at',
    columns: ['id', 'project_id', 'role', 'expires_at', 'created_at'],
  },
  {
    table: 'project_members',
    key: 'project_members',
    order: 'joined_at',
    columns: ['project_id', 'member_id', 'role', 'joined_at'],
  },
  {
    table: 'project_members',
    key: 'shared_with_me',
    order: 'joined_at',
    by: 'member_id',
    columns: ['project_id', 'role', 'joined_at'],
  },
  {
    table: 'specs',
    key: 'my_proposals',
    order: 'created_at',
    by: 'proposed_member',
    columns: ['project_id', 'number', 'title', 'request', 'criteria', 'state', 'created_at'],
  },
  {
    table: 'goals',
    key: 'goals',
    order: 'created_at',
    columns: [
      'id',
      'project_id',
      'measure',
      'named',
      'target',
      'days',
      'tries',
      'until',
      'ask',
      'level',
      'written_in',
      'start_value',
      'read_at',
      'now_value',
      'outcome',
      'ended_at',
      'created_at',
    ],
  },
  {
    table: 'goal_attempts',
    key: 'goal_attempts',
    order: 'created_at',
    columns: [
      'goal_id',
      'spec_id',
      'number',
      'title',
      'before_value',
      'after_value',
      'after_at',
      'created_at',
    ],
  },
  {
    table: 'loops',
    key: 'loops',
    order: 'created_at',
    columns: [
      'id',
      'project_id',
      'measure',
      'named',
      'test',
      'value',
      'days',
      'ask',
      'level',
      'written_in',
      'paused',
      'read_at',
      'now_value',
      'before_value',
      'result',
      'fired_at',
      'spec_id',
      'created_at',
    ],
  },
  {
    table: 'wake_sources',
    key: 'wake_sources',
    order: 'updated_at',
    columns: ['project_id', 'issues', 'remarks', 'updated_at'],
  },
  {
    // Without the address: whoever knows it can ring.
    table: 'bells',
    key: 'bells',
    order: 'created_at',
    columns: ['project_id', 'name', 'ask', 'level', 'paused', 'rang_at', 'created_at'],
  },
  {
    table: 'arrivals',
    key: 'arrivals',
    order: 'first_at',
    columns: [
      'project_id',
      'source',
      'title',
      'detail',
      'url',
      'author',
      'count',
      'outcome',
      'reason',
      'spec_id',
      'first_at',
      'last_at',
    ],
  },
  {
    table: 'journal',
    key: 'journal',
    order: 'at',
    columns: ['at', 'actor', 'kind', 'subject', 'data'],
  },
];

/** Tables with an `account_id` that the copy leaves out, and why. */
export const SKIPPED: Readonly<Record<string, string>> = {
  account_grants: 'only the sealed code host authorisation',
  model_passes: 'only the hash of the pass given to the agent',
  tool_sign_ins: 'a sign-in under way at a server, for ten minutes at most',
  oauth_codes: 'only the hash of a one-minute code',
  oauth_tokens: 'only the hash of an access token',
  bench_captures: 'images of a benchmark, listed in bench_entries',
  data_links: 'only the hash of the link that gives this copy',
  database_moves: 'only databases on their way to the account of the person, for a few seconds',
  copy_links: 'only the hash of the link that gives a copy of a database',
  stack_misses: 'which default tool a new project could not take, until she chooses one',
  measure_readings: 'totals read at her own audience tool and application, an hour old at most',
  measure_setups: 'only which spec counts the visits or adds a figure, listed in specs',
  signal_setups: 'only which spec adds the reporting of errors, listed in specs',
};

/** The account's own row: never the role of others, only hers. */
export const ACCOUNT_COLUMNS = [
  'id',
  'login',
  'name',
  'email',
  'role',
  'terms_version',
  'terms_accepted_at',
  'created_at',
] as const;

/** Column names that would carry a secret: never copied (checked by the test). */
export const SECRET_COLUMN = /sealed|hash|token|password|secret/i;

/** How long journal lines are kept. */
export const JOURNAL_MONTHS = 12;
/** A chat link to the copy lives this long, and opens once. */
export const LINK_MINUTES = 10;
/** The journal is pruned at most this often. */
export const PRUNE_EVERY_MS = 24 * 60 * 60 * 1000;

/** The file name of a copy: `pono-<login>-<YYYY-MM-DD>.json`. */
export function copyName(login: string, at: Date): string {
  const safe = login.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 60) || 'account';
  return `pono-${safe}-${at.toISOString().slice(0, 10)}.json`;
}

/** Whether the person wrote her own login to confirm (case ignored, spaces trimmed). */
export function confirmsLogin(written: unknown, login: string): boolean {
  return typeof written === 'string' && written.trim().toLowerCase() === login.toLowerCase();
}
