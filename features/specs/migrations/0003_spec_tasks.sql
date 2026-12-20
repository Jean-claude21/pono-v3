-- The steps a spec is built in (spec 017), agreed with the criteria before the code.
alter table specs add column tasks jsonb not null default '[]';
