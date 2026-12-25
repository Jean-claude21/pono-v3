-- A check of the test release proposes its repair (spec 051).
alter table specs drop constraint specs_proposed_by_check;
alter table specs add constraint specs_proposed_by_check
  check (proposed_by in ('person', 'review', 'routine', 'production', 'member', 'loop', 'goal',
    'issue', 'bell', 'check'));
