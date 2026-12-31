-- Where the journeys broke, with what the browser said: given to the agent sent back (spec 076).
alter table verdicts add column broken jsonb not null default '[]';
