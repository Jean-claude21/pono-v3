-- « À décider » (spec 027): the person's choice about e-mails, and the waits already announced.
create table inbox_settings (
  account_id uuid primary key references accounts (id) on delete cascade,
  mail boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table inbox_settings enable row level security;
alter table inbox_settings force row level security;
create policy inbox_settings_own on inbox_settings for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());

-- One e-mail per wait: the key says which wait (a spec at a gate, a secret asked).
create table inbox_sent (
  account_id uuid not null references accounts (id) on delete cascade,
  key text not null check (char_length(key) <= 200),
  sent_at timestamptz not null default now(),
  primary key (account_id, key)
);
alter table inbox_sent enable row level security;
alter table inbox_sent force row level security;
create policy inbox_sent_own on inbox_sent for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
