-- Spec 035: a spec the plan loop proposed may start without the first « yes », in a window.
-- autonomy: Pono launched it itself; starts_at: when it will; held: why it waits for the person.
alter table specs add column autonomy boolean not null default false;
alter table specs add column starts_at timestamptz;
alter table specs add column held text check (held in ('no_window', 'budget'));
create index specs_starts_at on specs (starts_at) where starts_at is not null;
