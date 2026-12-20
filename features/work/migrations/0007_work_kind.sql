-- Spec 018: a work builds (the agent changes the code) or verifies (a separate session judges the
-- criteria from captures, and delivers nothing).
alter table works add column kind text not null default 'build' check (kind in ('build', 'verify'));
