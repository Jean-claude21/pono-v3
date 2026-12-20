-- Ready feature « payments »: what is owed, and what Moneroo confirmed.
create table orders (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  -- An integer in the currency's unit, set by the server, never by the browser.
  amount integer not null check (amount > 0),
  currency text not null,
  email text not null,
  name text not null,
  status text not null default 'pending' check (status in ('pending', 'paid')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

-- One row per confirmed payment: the same payment delivered twice is recorded once.
create table payments (
  provider_id text primary key,
  order_id uuid not null references orders (id),
  amount integer not null,
  currency text not null,
  created_at timestamptz not null default now()
);
