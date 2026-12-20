-- The framing of a project (spec 015, D-027): type, the person's answers and the first phases,
-- kept so that a resumed creation writes the same brief and plan.
alter table projects add column frame jsonb;
