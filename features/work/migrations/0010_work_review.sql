-- Spec 019: a work may also review a spec once on staging (a separate session, delivers nothing).
alter table works drop constraint works_kind_check;
alter table works add constraint works_kind_check check (kind in ('build', 'verify', 'review'));
