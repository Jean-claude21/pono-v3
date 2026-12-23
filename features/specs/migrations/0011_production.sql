-- A spec may also come from what broke online (spec 028).
alter table specs drop constraint specs_proposed_by_check;
alter table specs add constraint specs_proposed_by_check
  check (proposed_by in ('person', 'review', 'routine', 'production'));
