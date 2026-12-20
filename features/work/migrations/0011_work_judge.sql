-- The quality bench's blind judge (spec 024): a separate session, like the verifier.
alter table works drop constraint works_kind_check;
alter table works add constraint works_kind_check check (kind in ('build', 'verify', 'review', 'judge'));
