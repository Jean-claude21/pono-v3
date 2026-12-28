-- A spec may be built by the agent included with Pono (spec 064).
alter table specs drop constraint specs_agent_check;
alter table specs add constraint specs_agent_check check (agent in ('claude', 'codex', 'opencode'));
