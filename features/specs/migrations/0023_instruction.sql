-- What was read for a sentence of the person proposes a change (spec 073).
alter table specs drop constraint specs_proposed_by_check;
alter table specs add constraint specs_proposed_by_check
  check (proposed_by in ('person', 'review', 'routine', 'production', 'member', 'loop', 'goal',
    'issue', 'bell', 'check', 'instruction'));
