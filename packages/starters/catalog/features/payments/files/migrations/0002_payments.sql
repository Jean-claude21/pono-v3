-- Ready feature « payments »: what is owed, the payments opened, and what the provider confirmed.
create table orders (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  -- In the currency's smallest unit (cents, or francs CFA), set by the server, never by the browser.
  amount integer not null check (amount > 0),
  currency text not null,
  email text not null,
  name text not null,
  status text not null default 'pending' check (status in ('pending', 'paid')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

-- One row per payment opened at the provider: a call about any other is ignored.
create table checkouts (
  id text primary key,
  provider text not null,
  order_id uuid not null references orders (id),
  created_at timestamptz not null default now()
);
create index checkouts_order on checkouts (order_id, created_at);

-- One row per confirmed payment: the same payment told twice is recorded once.
create table payments (
  provider_id text primary key references checkouts (id),
  order_id uuid not null references orders (id),
  amount integer not null,
  currency text not null,
  created_at timestamptz not null default now()
);
