-- An agent is a card, not a constraint (spec 069): only the shape of its name is checked here.
alter table works drop constraint works_agent_check;
alter table works add constraint works_agent_check check (agent ~ '^[a-z][a-z0-9-]{1,30}$');
alter table model_passes drop constraint model_passes_agent_check;
alter table model_passes add constraint model_passes_agent_check
  check (agent ~ '^[a-z][a-z0-9-]{1,30}$');
alter table agent_sign_ins drop constraint agent_sign_ins_agent_check;
alter table agent_sign_ins add constraint agent_sign_ins_agent_check
  check (agent ~ '^[a-z][a-z0-9-]{1,30}$');
