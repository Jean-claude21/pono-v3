-- The application's own figures beside the audience tool's (spec 041b): one reading of each per project.
alter table measure_readings add column kind text not null default 'audience'
  check (kind in ('audience', 'app'));
alter table measure_readings drop constraint measure_readings_pkey;
alter table measure_readings add primary key (project_id, kind);

-- And the last spec asked for each: to count the visits, or one more figure.
alter table measure_setups add column kind text not null default 'visits'
  check (kind in ('visits', 'figure'));
alter table measure_setups drop constraint measure_setups_pkey;
alter table measure_setups add primary key (project_id, kind);
