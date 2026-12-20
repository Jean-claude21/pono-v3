-- Spec 018: the pages the agent looked at during a work (Pono's look tool); the separate verifier
-- photographs them too, so it judges the pages the spec changed, whatever the stack.
alter table works add column pages text[] not null default '{}';
