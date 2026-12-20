-- The person's photos for a project (spec 018b). Reduced and stripped of their metadata (place
-- included) before they are kept; 24 per project at most (checked by the application).
create table photos (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  description text not null default '' check (char_length(description) <= 300),
  mime text not null check (mime in ('image/jpeg', 'image/webp', 'image/png')),
  width int not null,
  height int not null,
  bytes bytea not null,
  created_at timestamptz not null default now()
);
create index photos_project on photos (project_id, created_at);

alter table photos enable row level security;
alter table photos force row level security;

create policy photos_own on photos for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());

-- Each image the agent took (spec 018b): what a project used, for the daily limit of generation
-- and the administration's view of costs. Never the image itself.
create table image_uses (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  source text not null check (source in ('photos', 'library', 'generate')),
  path text not null,
  created_at timestamptz not null default now()
);
create index image_uses_project on image_uses (project_id, source, created_at);

alter table image_uses enable row level security;
alter table image_uses force row level security;

create policy image_uses_own on image_uses for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
