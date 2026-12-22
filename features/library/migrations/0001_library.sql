-- The person's own skills (spec 038e): text files the coding agent reads. Private to the account.
create table own_skills (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts (id) on delete cascade,
  name text not null check (name ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  description text not null check (char_length(description) between 1 and 1024),
  -- [{path, content}]
  files jsonb not null,
  -- Where it comes from, as the person saw it: an address, a file name, or null when written here.
  source text check (char_length(source) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, name)
);

-- The person's word on a skill in a project; without a line, the method proposes.
create table project_skills (
  project_id uuid not null references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  -- `pono.<name>`, or the id of one of the person's own.
  skill text not null check (char_length(skill) <= 80),
  is_on boolean not null,
  chosen_at timestamptz not null default now(),
  primary key (project_id, skill)
);
create index project_skills_account on project_skills (account_id);

alter table own_skills enable row level security;
alter table own_skills force row level security;
alter table project_skills enable row level security;
alter table project_skills force row level security;
create policy own_skills_own on own_skills for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
create policy project_skills_own on project_skills for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
