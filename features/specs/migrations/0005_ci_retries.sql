-- Spec 018: a red CI on a spec's pull request makes the agent resume, a few times at most.
-- ci_red keeps a red CI that came while the verifier was running, until it ends.
alter table specs add column ci_retries integer not null default 0;
alter table specs add column ci_red jsonb;
