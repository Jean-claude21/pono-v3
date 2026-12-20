-- Imported projects (spec 022, D-035): the repository already existed in the person's account.
-- `source_repository` is the repository asked for, kept so that a resumed import adopts the same.
alter table projects
  add column origin text not null default 'created' check (origin in ('created', 'imported')),
  add column source_repository text check (char_length(source_repository) <= 140);
