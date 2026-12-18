-- 0011 · WHICH BUILDS MAY STILL START A CHARGE
--
-- The splash screen has one dead end in it by design: a build too old to start
-- a charge safely is stopped there with no dismiss. That state needs somewhere
-- to read a floor from, and this is it — one row per platform, published by
-- operations, readable by anyone including a phone that has not signed in,
-- because the check has to happen before sign-in.
--
-- min_version is a FLOOR, not a nag. Raising it stops every older build
-- dead, so it is raised only when an older build would do something unsafe:
-- start a session it cannot stop, or show a price that is no longer the
-- tariff. latest_version is only for "there is a newer one", which the app
-- does not currently act on.

create table if not exists app_releases (
  platform      text primary key check (platform in ('ios','android')),
  min_version   text not null,
  latest_version text not null,
  -- what an older build would get wrong, in the words a driver would read
  reason        text,
  updated_at    timestamptz not null default now()
);

insert into app_releases (platform, min_version, latest_version, reason) values
  ('ios',     '1.0.0', '1.0.0', null),
  ('android', '1.0.0', '1.0.0', null)
on conflict (platform) do nothing;

alter table app_releases enable row level security;

-- Readable by everyone, including anon: the check runs before sign-in.
drop policy if exists app_releases_read on app_releases;
create policy app_releases_read on app_releases for select to anon, authenticated using (true);

-- No insert, update or delete policy for anon or authenticated. The floor is
-- raised from the console with the service role, never from a phone.
grant select on app_releases to anon, authenticated;
