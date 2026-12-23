-- The errors of the live application, in the person's own tracker too (spec 028b).
alter table tool_accounts drop constraint tool_accounts_category_check;
alter table tool_accounts add constraint tool_accounts_category_check
  check (category in ('hosting', 'database', 'email', 'errors'));
alter table project_tools drop constraint project_tools_category_check;
alter table project_tools add constraint project_tools_category_check
  check (category in ('hosting', 'database', 'email', 'errors'));
-- Where the person sees this project at the tool.
alter table project_tools add column page text
  check (page like 'https://%' and char_length(page) <= 500);
