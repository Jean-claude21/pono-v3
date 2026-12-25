-- An issue of the repository, or a bell the person wrote, proposes a spec (spec 049); a bell says with
-- « loop_level » whether it may be built.
alter table specs drop constraint specs_proposed_by_check;
alter table specs add constraint specs_proposed_by_check
  check (proposed_by in ('person', 'review', 'routine', 'production', 'member', 'loop', 'goal',
    'issue', 'bell'));
