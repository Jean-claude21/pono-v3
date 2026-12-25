-- A session that runs one check of a spec: it reads, answers, and delivers nothing (spec 050).
alter table works drop constraint works_kind_check;
alter table works add constraint works_kind_check check (kind in ('build', 'verify', 'review', 'judge', 'step'));
-- What a session that is not a build must answer to: read again after a restart of Pono.
alter table works add column duty jsonb;
