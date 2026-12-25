-- « Met en test sans demander » (spec 057): a good spec waits only for the code host's checks, until
-- this hour; then the person decides. The history says when Pono put it in test by itself.
alter table specs add column accept_by timestamptz;
create index specs_accept_by on specs (accept_by) where accept_by is not null;
alter table decisions drop constraint decisions_source_check;
alter table decisions add constraint decisions_source_check
  check (source in ('console', 'assistant', 'pono'));
