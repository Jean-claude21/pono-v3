-- Spec 037: an agent stopped by its usage limit is started again by Pono. resume_at is the full hour
-- it is tried again (null: nothing planned); resumes counts the automatic relaunches since the
-- person's last word or the last delivery.
alter table specs add column resume_at timestamptz;
alter table specs add column resumes integer not null default 0;
create index specs_resume_at on specs (resume_at) where resume_at is not null;
