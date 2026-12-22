-- Whether the project's agent may read this tool, through Pono only (spec 038f).
alter table project_tools add column agent_reads boolean not null default true;
