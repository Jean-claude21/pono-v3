-- An agent is a card, not a constraint (spec 069): only the shape of its name is checked here.
alter table specs drop constraint specs_agent_check;
alter table specs add constraint specs_agent_check check (agent ~ '^[a-z][a-z0-9-]{1,30}$');
