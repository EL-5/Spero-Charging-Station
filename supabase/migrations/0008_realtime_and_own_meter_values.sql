-- 0008 — the live charge needs two things the schema did not yet allow.
--
-- 1. REALTIME. The charge screen has to move without polling. Only two tables:
--    the session row (state, energy, idle) and the meter readings behind it.
--    Realtime respects row-level security, so a driver still receives only
--    their own session's changes. meter_values is partitioned by month; since
--    PostgreSQL 13 a partitioned table in a publication carries its partitions,
--    including ones add_meter_partition() creates later.
--
-- 2. A DRIVER MAY READ THEIR OWN METER READINGS. Until now meter_values was
--    staff-only, which is right for the estate's telemetry — a site host and
--    finance must never see it, and 0002 keeps them out. But the readings taken
--    during one driver's own charge are that driver's own charge. Without them
--    the live screen cannot show kW, state of charge, or that a reading has
--    gone stale, and "a stale reading shown as stale, never as live" is a
--    requirement. The scope is exactly one session at a time.

alter publication supabase_realtime add table public.sessions;
alter publication supabase_realtime add table public.meter_values;

-- So an UPDATE carries the old row and a client can see what changed rather
-- than re-reading the whole session.
alter table public.sessions replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'meter_values'
      and policyname = 'meter_values_own_read'
  ) then
    create policy meter_values_own_read on public.meter_values
      for select to authenticated
      using (exists (
        select 1 from public.sessions s
        where s.id = meter_values.session_id
          and s.driver_id = auth_driver_id()
      ));
  end if;
end $$;
