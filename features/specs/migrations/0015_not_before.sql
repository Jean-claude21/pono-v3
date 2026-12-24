-- The person chose when a validated spec may start (spec 053): a full hour, null: in its turn.
alter table specs add column not_before timestamptz;
create index specs_not_before on specs (not_before) where not_before is not null;
