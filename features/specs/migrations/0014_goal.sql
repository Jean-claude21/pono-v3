-- A goal proposes its specs one at a time (spec 043); « loop_level » says whether it may build them.
alter table specs drop constraint specs_proposed_by_check;
alter table specs add constraint specs_proposed_by_check
  check (proposed_by in ('person', 'review', 'routine', 'production', 'member', 'loop', 'goal'));
