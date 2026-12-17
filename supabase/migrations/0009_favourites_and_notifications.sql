-- 0009 — the two things screens 14 and 15 are about, which the schema had no
-- home for. Both are a driver's own and nobody else's.
--
-- Nothing in the app writes a notice: they are raised by the system, so the
-- grant is select and update and there is no insert at all. A driver can mark
-- one read and nothing more.

create table if not exists public.driver_favourites (
  driver_id uuid not null references public.drivers(id) on delete cascade,
  site_id   uuid not null references public.sites(id)   on delete cascade,
  saved_at  timestamptz not null default now(),
  primary key (driver_id, site_id)
);

do $$ begin
  create type notice_kind as enum ('charge', 'money', 'estate', 'account');
exception when duplicate_object then null; end $$;

create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  driver_id  uuid not null references public.drivers(id) on delete cascade,
  kind       notice_kind not null,
  title      text not null,
  body       text not null,
  session_id uuid references public.sessions(id) on delete set null,
  site_id    uuid references public.sites(id)    on delete set null,
  created_at timestamptz not null default now(),
  read_at    timestamptz
);

create index if not exists notifications_driver_idx
  on public.notifications (driver_id, created_at desc);

alter table public.driver_favourites enable row level security;
alter table public.notifications     enable row level security;

revoke all on public.driver_favourites, public.notifications from anon;
grant select, insert, delete on public.driver_favourites to authenticated;
grant select, update          on public.notifications     to authenticated;

do $$
begin
  if not exists (select 1 from pg_policies where tablename='driver_favourites' and policyname='fav_own') then
    create policy fav_own on public.driver_favourites
      for all to authenticated
      using (driver_id = auth_driver_id())
      with check (driver_id = auth_driver_id());
  end if;

  if not exists (select 1 from pg_policies where tablename='notifications' and policyname='notice_own_read') then
    create policy notice_own_read on public.notifications
      for select to authenticated using (driver_id = auth_driver_id());
  end if;
  if not exists (select 1 from pg_policies where tablename='notifications' and policyname='notice_own_mark') then
    create policy notice_own_mark on public.notifications
      for update to authenticated
      using (driver_id = auth_driver_id())
      with check (driver_id = auth_driver_id());
  end if;
end $$;
