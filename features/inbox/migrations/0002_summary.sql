-- The summary at the moment the person chose (spec 036). No row: no summary.
-- next_at: when the next one goes; last_at: what the next one starts from.
create table summary_settings (
  account_id uuid primary key references accounts (id) on delete cascade,
  days smallint[] not null check (cardinality(days) between 1 and 7),
  hour smallint not null check (hour between 0 and 23),
  time_zone text not null check (char_length(time_zone) <= 60),
  next_at timestamptz not null,
  last_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index summary_settings_next on summary_settings (next_at);
alter table summary_settings enable row level security;
alter table summary_settings force row level security;
create policy summary_settings_own on summary_settings for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
