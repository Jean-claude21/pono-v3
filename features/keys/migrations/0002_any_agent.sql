-- An agent is a card, not a constraint (spec 069): only the shape of its name is checked here.
alter table agent_connections drop constraint agent_connections_agent_check;
alter table agent_connections add constraint agent_connections_agent_check check (agent ~ '^[a-z][a-z0-9-]{1,30}$');
alter table agent_quotas drop constraint agent_quotas_agent_check;
alter table agent_quotas add constraint agent_quotas_agent_check check (agent ~ '^[a-z][a-z0-9-]{1,30}$');
