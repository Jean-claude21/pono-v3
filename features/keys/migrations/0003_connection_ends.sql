-- When a pasted sign-in stops working, as the file itself says (spec 076); null when it does not say.
alter table agent_connections add column ends_at timestamptz;
