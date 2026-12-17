-- ════════════════════════════════════════════════════════════════════════════
-- SPERO Charge — 0005_grants.sql — undo what Supabase granted on our behalf.
--
-- WHY THIS EXISTS. 0002_rls.sql grants SELECT to a named list and says of
-- v_connector_state: "granted to nobody: it is the engine, not a door." On a
-- plain PostgreSQL cluster that was true. On Supabase it was not. Supabase
-- ships ALTER DEFAULT PRIVILEGES granting new objects in `public` to anon and
-- authenticated, so every table, view and partition created by 0001 was granted
-- to both roles at the moment it was created — including the ones 0002 never
-- mentions.
--
-- This was found by running section C against the real project instead of only
-- against the local cluster, where it had passed. The grant surface is a
-- property of the platform, not of the schema, and it has to be asserted on the
-- platform.
--
-- What was actually exposed, measured rather than assumed:
--
--   v_connector_state   20 rows readable by anon. THE REAL DEFECT. It is a
--                       definer-rights view (security_invoker = false) that
--                       reaches past RLS on purpose, so a grant on it is a
--                       bypass and not a policy question. It carries bay id,
--                       state, power and session_id. No session id leaked at
--                       the time only because no charge was open; the next
--                       charge would have exposed one to anybody holding the
--                       publishable key.
--
--   meter_values_*      granted, but RLS is enabled on each partition with no
--                       policy, so a non-owner reads zero rows. The
--                       belt-and-braces in 0002 held. Revoked anyway, because
--                       0002 claims nothing is granted and that should be true.
--
--   drivers, sessions,  granted to anon, but every policy on them requires
--   wallets, and the    auth.uid() or auth_role(), so anon reads zero rows. The
--   rest of the estate  RLS model held. Revoked from anon regardless: a grant
--                       nobody needs is one policy mistake away from mattering.
-- ════════════════════════════════════════════════════════════════════════════

-- ─────────────────── 1 · the engine is not a door ───────────────────────────
-- v_connector_state derives occupancy by joining connectors to open sessions,
-- and almost nobody may read both of those tables. It stays owner-only and is
-- reached through v_bays_public (drivers), v_host_bays (hosts) and v_bay_state
-- (the console), each of which carries its own filter.
revoke all on v_connector_state from anon, authenticated;

-- ──────────────── 2 · the partitions, shut as 0002 said ─────────────────────
-- A partition is its own table with its own privileges. Nothing reads them
-- directly: queries go through the parent, which carries the policy.
do $$
declare t text;
begin
  for t in select c.relname from pg_class c
            join pg_inherits i on i.inhrelid = c.oid
            join pg_class p on p.oid = i.inhparent
           where p.relname = 'meter_values'
  loop
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- Production needs a new partition every month, and a partition created by hand
-- will pick up Supabase's default privileges again. This is the only supported
-- way to add one: it creates, enables RLS, and shuts the grant in one step.
create function add_meter_partition(p_month date) returns text
language plpgsql security definer set search_path = public, pg_catalog as $$
declare
  v_from date := date_trunc('month', p_month)::date;
  v_to   date := (date_trunc('month', p_month) + interval '1 month')::date;
  v_name text := 'meter_values_' || to_char(v_from, 'YYYY_MM');
begin
  if to_regclass('public.' || v_name) is not null then
    return v_name || ' already exists';
  end if;
  execute format(
    'create table public.%I partition of meter_values for values from (%L) to (%L)',
    v_name, v_from, v_to);
  execute format('alter table public.%I enable row level security', v_name);
  execute format('revoke all on public.%I from anon, authenticated', v_name);
  return v_name || ' created, RLS on, granted to nobody';
end $$;
comment on function add_meter_partition is 'Add a month of meter_values with RLS on and no grant. The only supported way to add one — a partition created by hand inherits Supabase''s default privileges.';

revoke all on function add_meter_partition(date) from public;
grant execute on function add_meter_partition(date) to service_role;

-- ──────────────── 3 · anon reads the price list and the map ─────────────────
-- And nothing else. These are the only objects an unauthenticated caller needs:
-- the published price, so the app can quote before anyone signs in, and the
-- map. Every other grant to anon came from the platform, not from us.
revoke all on sites, charger_models, roles, staff, staff_sites, chargers,
               connectors, connector_state, drivers, vehicles, wallets,
               wallet_movements, sessions, meter_values, session_charges,
               faults, audit_log
  from anon;

revoke all on host_sessions, v_host_bays, v_host_revenue, v_finance_estate,
               v_bay_state, v_wallet_reconstructed, v_wallet_proof,
               v_session_charge_lines, v_driver_month
  from anon;

-- re-assert what anon SHOULD have, so this migration states the whole surface
grant select on tariffs, connector_tariffs, vehicle_catalogue to anon;
grant select on v_sites_public, v_bays_public, v_site_availability to anon;

-- ──────── 4 · and stop the platform granting the next object for us ─────────
-- Without this, the next view or table added to public is granted to anon and
-- authenticated the moment it is created, and we are back here. Schema-level
-- default privileges are the lever; the grants above remain the intent.
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke all on functions from anon;

-- authenticated keeps nothing by default either. 0002's grant list is the only
-- thing that gives it a table, which is how it was always meant to read.
alter default privileges in schema public revoke all on tables from authenticated;
alter default privileges in schema public revoke all on sequences from authenticated;
alter default privileges in schema public revoke all on functions from authenticated;
