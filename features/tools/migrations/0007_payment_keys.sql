-- An account may hold a key for tests and a real one (spec 047): which, never the keys.
alter table tool_accounts add column modes text[] not null default '{}';
-- The addresses a tool calls on the application, by scope: {"production": {"url", "id"}}.
alter table project_tools add column bells jsonb not null default '{}';
