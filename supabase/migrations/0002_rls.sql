-- ════════════════════════════════════════════════════════════════════════════
-- SPERO Charge — 0002_rls.sql — row-level security on every table.
--
-- Enforces the role matrix of ADMIN-SIMPLIFY §7 and the driver rules of
-- BUILD-PLAN §2.11. Six staff roles and one driver role, no others:
--
--   technician  Today · Chargers · Problems · Settings        hardware, own sites
--   operator    + Charging now · Drivers                      no estate money
--   operations  all seven destinations
--   finance     Today · Money · Drivers · Settings            NO serial, NO OCPP,
--                                                             NO telemetry
--   host        Today · Chargers · Money, own site only        NO driver name, NO
--                                                             phone, NO technical
--                                                             column of any kind
--   owner       all seven destinations
--
-- THE LIMIT OF RLS, STATED ONCE. A policy filters ROWS; it cannot hide a
-- COLUMN. Where §7 hides columns rather than rows — the site host's "driver
-- names, phone numbers, serials, OCPP, telemetry", and finance's "serial, OCPP,
-- telemetry" — the table is not granted to that role at all, and a view that
-- selects only the permitted columns is granted instead. Those views are marked
-- `security_invoker = false` on purpose: they run as their owner, so they reach
-- past RLS, and each therefore carries its own site filter. They are the only
-- definer-rights views in the schema, and every one of them is listed below.
--
-- Nothing here grants INSERT, UPDATE or DELETE to staff. Every write is either
-- the gateway (service_role) or a SECURITY DEFINER money function that checks
-- the role's limit and writes its own audit row. A driver may edit their own
-- profile and their own cars, and nothing else.
--
-- Local note: anon / authenticated / service_role and auth.uid() come from
-- Supabase; scripts/local_stubs.sql stands in for them on a plain cluster.
-- ════════════════════════════════════════════════════════════════════════════

-- ════════════════════════ the staff lookup, once ═══════════════════════════
-- Three helpers so no policy repeats a subquery over staff. All are STABLE and
-- SECURITY DEFINER: they read staff on behalf of a caller who is not allowed to
-- read all of staff, and they pin search_path so the definer right cannot be
-- turned against the schema.

create function auth_staff_id() returns uuid
language sql stable security definer set search_path = public, pg_catalog as $$
  select id from staff where auth_uid = auth.uid() and state = 'active'
$$;
comment on function auth_staff_id is 'The staff row of the caller, or null if the caller is not active staff.';

create function auth_role() returns staff_role
language sql stable security definer set search_path = public, pg_catalog as $$
  select role from staff where auth_uid = auth.uid() and state = 'active'
$$;
comment on function auth_role is 'The caller''s single staff role, or null for a driver or a stranger.';

create function auth_sites() returns uuid[]
language sql stable security definer set search_path = public, pg_catalog as $$
  select case
           when s.all_sites then (select coalesce(array_agg(id), '{}'::uuid[]) from sites)
           else coalesce((select array_agg(ss.site_id) from staff_sites ss
                           where ss.staff_id = s.id), '{}'::uuid[])
         end
  from staff s
  where s.auth_uid = auth.uid() and s.state = 'active'
$$;
comment on function auth_sites is 'Every site the caller is scoped to. Null for a non-staff caller, so site_id = any(auth_sites()) is false for them.';

create function auth_driver_id() returns uuid
language sql stable security definer set search_path = public, pg_catalog as $$
  select id from drivers
   where auth_uid = auth.uid() and state in ('active','deletion_pending')
$$;
comment on function auth_driver_id is 'The driver row of the caller, or null. A blocked or deleted account resolves to null.';

revoke all on function auth_staff_id(), auth_role(), auth_sites(), auth_driver_id() from public;
grant execute on function auth_staff_id(), auth_role(), auth_sites(), auth_driver_id()
  to anon, authenticated, service_role;

-- ═════════════════════════════ enable, all of it ════════════════════════════

alter table sites             enable row level security;
alter table charger_models    enable row level security;
alter table roles             enable row level security;
alter table staff             enable row level security;
alter table staff_sites       enable row level security;
alter table chargers          enable row level security;
alter table connectors        enable row level security;
alter table tariffs           enable row level security;
alter table connector_tariffs enable row level security;
alter table drivers           enable row level security;
alter table vehicle_catalogue enable row level security;
alter table vehicles          enable row level security;
alter table wallets           enable row level security;
alter table wallet_movements  enable row level security;
alter table sessions          enable row level security;
alter table meter_values      enable row level security;
alter table session_charges   enable row level security;
alter table connector_state   enable row level security;
alter table faults            enable row level security;
alter table audit_log         enable row level security;

-- A partition is its own table with its own privileges: a policy on the parent
-- does not reach a query sent straight at meter_values_2026_09. Nothing is
-- granted on the partitions, which is what keeps them shut, and RLS is enabled
-- on each with no policy at all so that a later careless GRANT still yields no
-- rows. Only the owner and service_role (BYPASSRLS) read them directly.
do $$
declare t text;
begin
  for t in select c.relname from pg_class c
            join pg_inherits i on i.inhrelid = c.oid
            join pg_class p on p.oid = i.inhparent
           where p.relname = 'meter_values'
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ═══════════════════════════════ the estate ═════════════════════════════════

-- sites carries host_name and host_share — one host's commercial terms must not
-- be readable by another, and a driver has no business with either. Drivers and
-- the app read v_sites_public instead.
create policy sites_staff_read on sites for select to authenticated
using (
  case auth_role()
    when 'operations' then true
    when 'owner'      then true
    when 'finance'    then true
    when 'technician' then id = any(auth_sites())
    when 'operator'   then id = any(auth_sites())
    when 'host'       then id = any(auth_sites())
    else false
  end);

-- min_firmware and ocpp_versions are technical columns. §7 hides them from
-- finance and from the host, so neither role is granted the catalogue.
create policy models_staff_read on charger_models for select to authenticated
using (auth_role() in ('technician','operator','operations','owner'));

-- chargers holds serial_plate, serial_reported, firmware_reported and
-- ocpp_version. Those are precisely the columns §7 hides from finance and from
-- the site host. A row policy cannot hide them, so finance and host get no row
-- here at all and read v_finance_estate / v_host_bays instead.
create policy chargers_staff_read on chargers for select to authenticated
using (
  case auth_role()
    when 'operations' then true
    when 'owner'      then true
    when 'technician' then site_id = any(auth_sites())
    when 'operator'   then site_id = any(auth_sites())
    else false
  end);

create policy connectors_staff_read on connectors for select to authenticated
using (
  case auth_role()
    when 'operations' then true
    when 'owner'      then true
    when 'technician' then site_id = any(auth_sites())
    when 'operator'   then site_id = any(auth_sites())
    else false
  end);

-- live telemetry: power, volts, vendor error codes. Hidden from finance and the
-- host by §7; the driver-facing state is published through v_bays_public.
create policy connector_state_staff_read on connector_state for select to authenticated
using (
  case auth_role()
    when 'operations' then true
    when 'owner'      then true
    when 'technician' then exists (select 1 from connectors c
                                    where c.id = connector_id
                                      and c.site_id = any(auth_sites()))
    when 'operator'   then exists (select 1 from connectors c
                                    where c.id = connector_id
                                      and c.site_id = any(auth_sites()))
    else false
  end);

-- ════════════════════════════════ the price ═════════════════════════════════
-- A published price is public: the app quotes it before anyone signs in.
create policy tariff_public_read on tariffs for select to anon, authenticated
using (state = 'published');
create policy tariff_staff_read on tariffs for select to authenticated
using (auth_role() in ('operations','finance','owner'));

create policy connector_tariffs_public_read on connector_tariffs for select to anon, authenticated
using (exists (select 1 from tariffs t where t.id = tariff_id and t.state = 'published'));
create policy connector_tariffs_staff_read on connector_tariffs for select to authenticated
using (auth_role() in ('operations','finance','owner'));

-- ══════════════════════════ drivers and their cars ══════════════════════════

create policy driver_self_read on drivers for select to authenticated
using (auth_uid = auth.uid());

-- a driver may correct their own details but cannot unblock themselves
create policy driver_self_update on drivers for update to authenticated
using (auth_uid = auth.uid())
with check (auth_uid = auth.uid() and state = 'active');

-- Drivers is in the rail of operator, operations and finance. It is NOT in the
-- technician's and NOT in the host's: the host sees "Driver 4 of 6" and there is
-- no control to reveal it, which here means no row at all.
create policy driver_staff_read on drivers for select to authenticated
using (auth_role() in ('operator','operations','finance','owner'));

create policy vehicle_own on vehicles for select to authenticated
using (driver_id = auth_driver_id());
create policy vehicle_own_insert on vehicles for insert to authenticated
with check (driver_id = auth_driver_id());
create policy vehicle_own_update on vehicles for update to authenticated
using (driver_id = auth_driver_id()) with check (driver_id = auth_driver_id());
create policy vehicle_own_delete on vehicles for delete to authenticated
using (driver_id = auth_driver_id());
-- support needs the car to explain a charge; finance does not
create policy vehicle_staff_read on vehicles for select to authenticated
using (auth_role() in ('operator','operations','owner'));

create policy catalogue_read on vehicle_catalogue for select to anon, authenticated
using (true);

-- ═══════════════════════════ people and the rules ═══════════════════════════

create policy staff_self_read on staff for select to authenticated
using (auth_uid = auth.uid());
create policy staff_admin_read on staff for select to authenticated
using (auth_role() in ('operations','owner'));
-- No update policy, for anybody: "Nobody changes their own role. Ask the Owner."
-- A role change is a SECURITY DEFINER function that writes its own audit row.

create policy staff_sites_self_read on staff_sites for select to authenticated
using (staff_id = auth_staff_id());
create policy staff_sites_admin_read on staff_sites for select to authenticated
using (auth_role() in ('operations','owner'));

-- the role matrix and its money limits are printed to whoever is being granted
-- a role, so any signed-in person may read it
create policy roles_read on roles for select to authenticated using (true);

-- ══════════════════════════════ the wallet ══════════════════════════════════

create policy wallet_own_read on wallets for select to authenticated
using (driver_id = auth_driver_id());
create policy wallet_staff_read on wallets for select to authenticated
using (auth_role() in ('operator','operations','finance','owner'));
-- no write policy at all. Only credit_wallet() / refund_to_wallet(), which run
-- as their owner and enforce the GHS 50 / GHS 500 / unlimited limits of §7.

create policy movements_own_read on wallet_movements for select to authenticated
using (exists (select 1 from wallets w
                where w.id = wallet_id and w.driver_id = auth_driver_id()));
create policy movements_staff_read on wallet_movements for select to authenticated
using (auth_role() in ('operator','operations','finance','owner'));
-- append-only: no insert, update or delete policy, and a trigger raises anyway.

-- ═════════════════════════════ charging sessions ════════════════════════════

create policy session_own_read on sessions for select to authenticated
using (driver_id = auth_driver_id());

create policy session_staff_read on sessions for select to authenticated
using (
  case auth_role()
    when 'operator'   then true
    when 'operations' then true
    when 'owner'      then true
    when 'finance'    then state = 'closed'                        -- money, not the shift
    when 'technician' then site_id = any(auth_sites()) and state <> 'closed'
    else false                                                     -- host: never this table
  end);

-- A live row is never edited (ADMIN-UX B3). Ending a charge by hand is
-- close_session_manually(), which is Operations' alone and bills the last meter
-- reading. The absence of an UPDATE policy is the enforcement.

create policy charges_own_read on session_charges for select to authenticated
using (exists (select 1 from sessions s
                where s.id = session_id and s.driver_id = auth_driver_id()));
create policy charges_staff_read on session_charges for select to authenticated
using (auth_role() in ('operator','operations','finance','owner'));

-- raw telemetry. §7 hides telemetry from finance and from the host.
create policy meter_values_staff_read on meter_values for select to authenticated
using (
  case auth_role()
    when 'operations' then true
    when 'owner'      then true
    when 'technician' then exists (select 1 from sessions s
                                    where s.id = session_id
                                      and s.site_id = any(auth_sites()))
    else false
  end);

-- ═══════════════════════════ problems and the log ═══════════════════════════

-- Problems is not in finance's rail and not in the host's.
create policy faults_staff_read on faults for select to authenticated
using (
  case auth_role()
    when 'operator'   then true
    when 'operations' then true
    when 'owner'      then true
    when 'technician' then site_id = any(auth_sites())
    else false
  end);

create policy audit_read on audit_log for select to authenticated
using (
  case auth_role()
    when 'owner'      then true
    when 'operations' then action not like 'money.%'
    when 'finance'    then action like 'money.%' or action like 'settlement.%'
    else actor_staff = auth_staff_id()
  end);
-- and no insert, update or delete policy for anybody, ever.

-- ════════════════════ views that hide what a policy cannot ══════════════════
-- Every view below runs with the rights of its owner (security_invoker = false,
-- the default) and so reaches past RLS. That is the point: it is how a column is
-- withheld. Each one therefore filters by auth_sites() / auth_role() itself.

-- What any signed-in or anonymous caller may know about a site: where it is and
-- when it opens. Not who hosts it and not on what terms.
create view v_sites_public with (security_invoker = false) as
select id as site_id, code, name, area, lat, lon, open_24h, opens, closes, power_ceiling_kw
from sites where state = 'active';

-- What the app shows a driver about a bay: its printed id, its standard, its kW
-- and whether it is free. No serial, no OCPP identity, no vendor error code.
create view v_bays_public with (security_invoker = false) as
select v.bay_id, v.bay_no, s.code as site_code, s.name as site_name,
       v.standard, v.rated_kw, v.public_state
from v_connector_state v
join sites s on s.id = v.site_id
join connectors c on c.id = v.connector_id
where c.published and c.retired_at is null and s.state = 'active';

-- THE HOST, in full. ADMIN-SIMPLIFY §7 hides driver names, phone numbers,
-- serials, OCPP and telemetry from a site host. Hosts therefore hold no grant on
-- sessions, drivers, chargers, connectors, connector_state or meter_values; they
-- read these three views and nothing else. There is no driver column in any of
-- them, and no control anywhere to reveal one.
create view host_sessions with (security_invoker = false) as
select s.reference, c.bay_id, s.started_at, s.ended_at,
       round(s.energy_wh / 1000.0, 1) as kwh,
       sc.energy_amount, sc.host_share_rate, sc.host_share_amount
from sessions s
join connectors c       on c.id = s.connector_id
join session_charges sc on sc.session_id = s.id
where s.state = 'closed' and not s.is_test
  and auth_role() = 'host' and s.site_id = any(auth_sites());

create view v_host_bays with (security_invoker = false) as
select v.bay_id, v.bay_no, v.standard, v.rated_kw, v.public_state
from v_connector_state v
join connectors c on c.id = v.connector_id
where c.retired_at is null
  and auth_role() = 'host' and v.site_id = any(auth_sites());

-- the host's Money: their own energy and their own share, by day. Nothing about
-- Spero's channels, merchant fees or settlement.
create view v_host_revenue with (security_invoker = false) as
select s.site_id, date_trunc('day', s.started_at)::date as day,
       count(*) as sessions,
       round(sum(sc.energy_kwh), 1) as kwh,
       sum(sc.energy_amount)        as energy_amount,
       sum(sc.host_share_amount)    as host_share_amount
from sessions s
join session_charges sc on sc.session_id = s.id
where s.state = 'closed' and not s.is_test
  and auth_role() = 'host' and s.site_id = any(auth_sites())
group by 1, 2;

-- FINANCE. §7 hides serial, OCPP and telemetry from finance, so finance holds no
-- grant on chargers, charger_models, connectors, connector_state or
-- meter_values. What finance legitimately needs of the estate is which bay stood
-- where at what rating, which is all this view carries.
create view v_finance_estate with (security_invoker = false) as
select c.bay_id, c.bay_no, s.code as site_code, s.name as site_name,
       c.standard, c.rated_kw, c.published, c.published_at, c.retired_at,
       s.host_name, s.host_share
from connectors c
join sites s on s.id = c.site_id
where auth_role() in ('finance','operations','owner');

-- ═══════════════ the 0001 views, split by who they answer to ═══════════════
-- Four of them read tables whose row policies already say the right thing, so
-- they are switched to the caller's own rights: through these a person sees
-- exactly what RLS lets them see of the tables underneath, no more.
alter view v_wallet_reconstructed set (security_invoker = true);
alter view v_wallet_proof         set (security_invoker = true);
alter view v_session_charge_lines set (security_invoker = true);
alter view v_driver_month         set (security_invoker = true);

-- v_connector_state is NOT one of them. It derives occupancy by joining
-- connectors to open sessions, and almost nobody may read both of those tables:
-- a driver may read neither, a host may read neither. It therefore keeps owner
-- rights, is granted to no one, and is the engine behind the three views that
-- are granted — v_bays_public (drivers), v_host_bays (hosts) and v_bay_state
-- (the console). Each of those carries its own filter.
create view v_bay_state with (security_invoker = false) as
select v.connector_id, v.site_id, v.bay_id, v.bay_no, v.standard, v.rated_kw,
       v.public_state, v.session_id, v.power_w, v.as_at
from v_connector_state v
where case auth_role()
        when 'operations' then true
        when 'owner'      then true
        when 'technician' then v.site_id = any(auth_sites())
        when 'operator'   then v.site_id = any(auth_sites())
        else false
      end;

-- the free / in use / unavailable counts the app's map and station headers show.
-- Counts only: no bay id, no driver, no session.
-- (v_site_availability keeps owner rights for the same reason as above.)

-- ═════════════════════════════════ grants ══════════════════════════════════

revoke all on all tables in schema public from public;
grant usage on schema public to anon, authenticated, service_role;

-- read, subject to the policies above
grant select on sites, charger_models, roles, staff, staff_sites, chargers,
                connectors, connector_state, tariffs, connector_tariffs, drivers,
                vehicle_catalogue, vehicles, wallets, wallet_movements, sessions,
                meter_values, session_charges, faults, audit_log
  to authenticated;

-- the only rows a driver may write directly
grant update (first_name, last_name, email, momo_msisdn, default_psp,
              charge_limit_pct, deletion_requested_at) on drivers to authenticated;
grant insert, update, delete on vehicles to authenticated;

-- what an unauthenticated caller may read: the published price list and the map
grant select on tariffs, connector_tariffs, vehicle_catalogue to anon;
grant select on v_sites_public, v_bays_public to anon, authenticated;

grant select on host_sessions, v_host_bays, v_host_revenue, v_finance_estate,
                v_bay_state, v_wallet_reconstructed, v_wallet_proof,
                v_session_charge_lines, v_driver_month
  to authenticated;
grant select on v_site_availability to anon, authenticated;
-- v_connector_state itself is granted to nobody: it is the engine, not a door.

-- the gateway and the money functions. service_role has BYPASSRLS, as it does on
-- Supabase, which is why no policy above mentions it.
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
