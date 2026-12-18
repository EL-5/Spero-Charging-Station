-- ════════════════════════════════════════════════════════════════════════════
-- 0014b · THE SAME, FOR VIEWS — AND ONE THAT WAS WIDE OPEN
--
-- 0014's sweep covered tables and partitions (relkind r, p) and missed views.
-- Most views here are joins or aggregates, so Postgres will not write through
-- them whatever the grant says. `v_sites_public` is not: it is a plain filtered
-- select over `sites`, so Postgres treats it as auto-updatable — and the view
-- is owned by postgres without `security_invoker`, so a write through it runs
-- with the owner's rights and never meets sites' row-level security.
--
-- `anon` held INSERT and UPDATE on it. The publishable key ships inside the
-- driver app, so that is anyone who installed it: rename Kotoka Airport Hub,
-- move its coordinates into the sea, change the opening hours every driver
-- plans around, or add a site that does not exist. No money moves. Drivers
-- drive to places that are not there.
--
-- `v_gateway_health` is auto-updatable too, but was never granted to either
-- role, so nothing could reach it.
--
-- The lesson for every future view: a view is not read-only because it is
-- called v_something. Grant SELECT and nothing else, and set
-- `security_invoker = true` on any view whose base table has row-level
-- security worth honouring.
-- ════════════════════════════════════════════════════════════════════════════

do $$
declare r record;
begin
  for r in
    select c.relname
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('v', 'm')
  loop
    execute format(
      'revoke insert, update, delete on public.%I from anon, authenticated',
      r.relname);
  end loop;
end $$;

-- ── prove it afterwards ────────────────────────────────────────────────────
--   select table_name, privilege_type, count(*)
--   from information_schema.column_privileges
--   where table_schema = 'public' and grantee in ('anon','authenticated')
--     and privilege_type in ('INSERT','UPDATE','DELETE')
--   group by table_name, privilege_type order by table_name;
--
-- Expect four rows, all `authenticated`: drivers UPDATE (8),
-- notifications UPDATE (1), vehicles INSERT/UPDATE (12), driver_favourites
-- INSERT (3). Nothing for anon, anywhere.
