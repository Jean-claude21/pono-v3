-- Pono's own errors, grouped (spec 013, D-023): one line per kind and code, counted.
create table incidents (
  key text primary key,
  kind text not null,
  code text not null,
  sample text not null default '',
  count integer not null default 1,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now()
);
create index incidents_last on incidents (last_at desc);
-- No person's data here: the system role only.
alter table incidents enable row level security;
alter table incidents force row level security;
create policy incidents_system on incidents for all
  using (pono_is_system()) with check (pono_is_system());
