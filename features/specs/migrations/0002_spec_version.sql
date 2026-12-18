-- A version number, raised at every change: a decision only passes on the version it read (009).
alter table specs add column version integer not null default 0;
