-- A tool may serve several categories (spec 045): its adapter says which, so an account no longer
-- carries one, and the database no longer holds the list.
-- Two accounts could share a name across categories: the later ones take « name 2 », « name 3 »…
do $$
declare
  twin record;
  n integer;
  wanted text;
begin
  for twin in
    select id, account_id, label from (
      select id, account_id, label, created_at,
        row_number() over (partition by account_id, label order by created_at, id) as rank
      from tool_accounts) ranked
    where rank > 1 order by created_at, id
  loop
    n := 2;
    loop
      wanted := left(twin.label, 55) || ' ' || n;
      exit when not exists (
        select 1 from tool_accounts where account_id = twin.account_id and label = wanted);
      n := n + 1;
    end loop;
    update tool_accounts set label = wanted where id = twin.id;
  end loop;
end $$;
alter table tool_accounts drop column category;
alter table tool_accounts add constraint tool_accounts_label unique (account_id, label);
alter table project_tools drop constraint project_tools_category_check;
alter table project_tools add constraint project_tools_category_check
  check (category ~ '^[a-z]{2,20}$');
