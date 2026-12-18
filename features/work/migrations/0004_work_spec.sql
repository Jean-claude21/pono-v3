-- A work belongs to the spec it builds (spec 009). The spec table lives in the specs feature,
-- which migrates after work: the column is a plain uuid, kept consistent by the specs feature.
alter table works add column spec_id uuid;
create index works_spec on works (spec_id) where spec_id is not null;
