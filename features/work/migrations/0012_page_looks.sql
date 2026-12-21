-- Pages as the verifier saw them (spec 024e): per project, page and device. A spec's own looks wait
-- (merged_at null); when it reaches staging they become the page « before » the next spec, and the
-- older look of the same page goes. An abandoned spec keeps nothing.
create table page_looks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  spec_id uuid not null,
  path text not null check (char_length(path) <= 200),
  device text not null check (device in ('desktop', 'phone')),
  mime text not null,
  bytes bytea not null check (octet_length(bytes) <= 1048576),
  merged_at timestamptz,
  created_at timestamptz not null default now()
);
create index page_looks_project on page_looks (project_id, path, device);
create index page_looks_spec on page_looks (spec_id);
create index page_looks_account on page_looks (account_id);
alter table page_looks enable row level security;
alter table page_looks force row level security;
create policy page_looks_own on page_looks for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
