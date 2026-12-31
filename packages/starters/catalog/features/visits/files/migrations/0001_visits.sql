-- Totals only: how many visits began in each hour. Nothing about who.
create table visit_hours (
  hour timestamptz primary key,
  visits integer not null default 0 check (visits >= 0)
);
