-- A loop the person wrote proposes specs too (spec 042); whether it may build one is said by the loop.
alter table specs drop constraint specs_proposed_by_check;
alter table specs add constraint specs_proposed_by_check
  check (proposed_by in ('person', 'review', 'routine', 'production', 'member', 'loop'));
alter table specs add column loop_level text check (loop_level in ('propose', 'build'));
