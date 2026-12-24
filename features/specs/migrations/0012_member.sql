-- A contributor of the project may propose a spec (spec 039); it waits for the owner's « yes ».
-- Their account gone, the proposal stays without a name.
alter table specs drop constraint specs_proposed_by_check;
alter table specs add constraint specs_proposed_by_check
  check (proposed_by in ('person', 'review', 'routine', 'production', 'member'));
alter table specs add column proposed_member uuid references accounts (id) on delete set null;
create index specs_proposed_member on specs (proposed_member) where proposed_member is not null;
