-- A session that reads for a sentence of the person, answers, and delivers nothing (spec 073).
alter table works drop constraint works_kind_check;
alter table works add constraint works_kind_check check (kind in ('build', 'verify', 'review', 'judge', 'step', 'ask'));
