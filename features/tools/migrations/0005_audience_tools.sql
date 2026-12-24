-- The visits of the live application, in the person's own audience tool (spec 041).
alter table tool_accounts drop constraint tool_accounts_category_check;
alter table tool_accounts add constraint tool_accounts_category_check
  check (category in ('hosting', 'database', 'email', 'errors', 'audience'));
alter table project_tools drop constraint project_tools_category_check;
alter table project_tools add constraint project_tools_category_check
  check (category in ('hosting', 'database', 'email', 'errors', 'audience'));
