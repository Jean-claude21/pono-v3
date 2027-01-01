-- The spec that makes the application count what a goal needs, asked by the person in one word (spec 076).
alter table goals add column count_spec_id uuid references specs (id) on delete set null;
create index goals_count_spec on goals (count_spec_id) where count_spec_id is not null;
