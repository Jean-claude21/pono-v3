-- What people say of the application, without who said it.
create table feedback (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('problem', 'idea', 'liked')),
  words text not null check (char_length(words) between 3 and 2000),
  page text not null,
  created_at timestamptz not null default now()
);
create index feedback_created on feedback (created_at);
