-- What a person tells Pono to follow, to use, or to always do, in their own words (spec 073).
create table instructions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  said text not null,
  lang text not null check (lang in ('fr', 'en')),
  written_in text not null check (written_in in ('console', 'assistant')),
  -- `reading`: an agent has to read it; `unread`: not understood; `asked`: the person confirms; `kept`.
  state text not null check (state in ('reading', 'unread', 'asked', 'kept')),
  reading jsonb,
  why text,
  answer integer,
  level text not null default 'propose' check (level in ('signal', 'propose', 'build')),
  paused boolean not null default false,
  -- The loop a figure became: they are one thing, removed together.
  loop_id uuid references loops (id) on delete cascade,
  -- The last daily reading of what it follows, and what was already told, never told twice.
  read_at timestamptz,
  asked_at timestamptz,
  -- A session that died is started again once, not more.
  tries integer not null default 0,
  last_text text,
  told jsonb not null default '[]',
  waiting_since timestamptz,
  seen_at timestamptz,
  spec_id uuid references specs (id) on delete set null,
  created_at timestamptz not null default now()
);
create index instructions_project on instructions (project_id);
create index instructions_account on instructions (account_id);
create index instructions_loop on instructions (loop_id);
create index instructions_spec on instructions (spec_id);

alter table instructions enable row level security;
alter table instructions force row level security;
create policy instructions_own on instructions for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
