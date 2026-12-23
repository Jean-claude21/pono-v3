-- Going live and coming back (spec 026).
alter table releases
  -- The exact commit of staging the person said yes to.
  add column wanted text,
  -- It changes the database in a way the version before cannot live with; the person accepted it.
  add column breaking boolean not null default false,
  -- Going back: the release served again, and the one it replaces.
  add column back_to uuid references releases (id) on delete set null,
  add column undone uuid references releases (id) on delete set null,
  -- The database was put back too, on the person's word.
  add column restored_at timestamptz;

alter table release_sites
  -- The copy of the database taken before a release; the host may keep only one.
  add column snapshot_id text,
  add column snapshot_at timestamptz,
  add column snapshot_release uuid,
  -- What the last restoration replaced, kept until the next release.
  add column kept_branch text;
