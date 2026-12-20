-- What a created project started from (spec 023, D-037): Pono's application starter or an empty
-- repository. Projects made before keep `none`, which is what they had.
alter table projects
  add column starter text not null default 'none' check (starter in ('app', 'none'));
