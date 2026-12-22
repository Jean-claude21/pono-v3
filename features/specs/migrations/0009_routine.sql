-- Spec 036: a routine of the person's assistant may propose the next spec, like a review does.
alter table specs drop constraint specs_proposed_by_check;
alter table specs add constraint specs_proposed_by_check
  check (proposed_by in ('person', 'review', 'routine'));
