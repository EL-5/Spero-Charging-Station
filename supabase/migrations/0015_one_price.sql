-- ════════════════════════════════════════════════════════════════════════════
-- 0015 · ONE IMPLEMENTATION OF THE PRICE, AND A LIVE FIGURE TO READ
--
-- The receipt was always right: session_charges is written once, at close, by
-- a trigger, from the tariff in force when the charge started. The *running*
-- figure was not. charging.tsx multiplied kWh by the tariff and idle seconds
-- by the idle rate in the client, and use-charge.ts did the same in its
-- `estimate`. Its comment claimed this was "the same arithmetic on the same
-- tariff". It was not:
--
--   · it used `idle_accrued_seconds` — every second the gun stayed in after
--     draw stopped, grace period included — where the bill uses `idle_seconds`,
--     the billable remainder. The driver saw an idle fee they were never
--     going to be charged.
--   · it ignored `idle_cap` entirely, so a long idle overstated without limit.
--   · it would keep drifting, because two implementations always do.
--
-- So the arithmetic moves to one function that both the trigger and the app
-- read, and the app stops reckoning. A driver watching a charge and a driver
-- reading the receipt now see figures produced by the same code.
--
-- price_session is SECURITY DEFINER for a specific reason: a driver may only
-- read tariffs whose state is 'published', and a session's tariff may since
-- have been superseded. Pricing an older session must not depend on whether
-- its tariff is still on sale.
-- ════════════════════════════════════════════════════════════════════════════

-- ── the one place a price is turned into money ─────────────────────────────
create or replace function price_session(
  p_energy_wh            bigint,
  p_idle_seconds         integer,
  p_idle_accrued_seconds integer,
  p_tariff               uuid)
returns table (
  energy_kwh       numeric(10,3),
  energy_amount    numeric(12,2),
  session_fee      numeric(12,2),
  idle_min         integer,
  idle_accrued_min integer,
  idle_amount      numeric(12,2),
  total            numeric(12,2))
language plpgsql
stable
security definer
set search_path = public, pg_catalog
as $$
declare t record;
begin
  select * into t from tariffs where id = p_tariff;
  if not found then
    raise exception 'no such tariff %', p_tariff;
  end if;

  energy_kwh       := round(coalesce(p_energy_wh, 0) / 1000.0, 3);
  energy_amount    := round(energy_kwh * t.energy_per_kwh, 2);
  session_fee      := t.session_fee;
  idle_min         := floor(coalesce(p_idle_seconds, 0) / 60.0);
  idle_accrued_min := floor(coalesce(p_idle_accrued_seconds, 0) / 60.0);
  idle_amount      := round(idle_min * t.idle_per_min, 2);
  if t.idle_cap is not null then
    idle_amount := least(idle_amount, t.idle_cap);
  end if;
  total            := round(energy_amount + session_fee + idle_amount, 2);
  return next;
end $$;

comment on function price_session is
  'The only arithmetic that turns energy and idle time into cedis. Used by the close trigger for the bill and by v_session_live for the running figure, so the two can never disagree.';

revoke execute on function price_session(bigint, integer, integer, uuid) from public, anon, authenticated;

-- ── the close trigger now reads it rather than repeating it ────────────────
create or replace function compute_session_charges(p_session uuid) returns void
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  s record;
  m record;
  v_host_rate numeric(5,4);
begin
  select * into s from sessions where id = p_session;
  if not found then raise exception 'no such session %', p_session; end if;
  if s.state <> 'closed' then
    raise exception 'session % is % — charges are computed at close only', p_session, s.state;
  end if;

  select coalesce(host_share, 0) into v_host_rate from sites where id = s.site_id;

  select * into m from price_session(
    s.energy_wh, s.idle_seconds, s.idle_accrued_seconds, s.tariff_id);

  insert into session_charges (
    session_id, tariff_id, energy_kwh, energy_amount, session_fee,
    idle_min, idle_accrued_min, idle_amount, total,
    host_share_rate, host_share_amount)
  values (
    s.id, s.tariff_id, m.energy_kwh, m.energy_amount, m.session_fee,
    m.idle_min, m.idle_accrued_min, m.idle_amount, m.total,
    v_host_rate, round(m.energy_amount * v_host_rate, 2))
  on conflict (session_id) do nothing;   -- a close is idempotent; money is frozen
end $$;

revoke execute on function compute_session_charges(uuid) from public, anon, authenticated;

-- ── what a charge costs while it is still running ──────────────────────────
-- Deliberately a view with the driver's own filter in it, matching the eight
-- views already in this schema. It reads the newest meter reading and prices
-- it with the same function the bill uses. `stale` is the same ninety seconds
-- the app has always drawn its warning at — now stated once, here, rather than
-- as a constant in a phone.
create or replace view v_session_live as
select
  s.id                                               as session_id,
  s.reference,
  s.state,
  s.started_at,
  s.tariff_id,
  r.taken_at                                         as as_at,
  r.energy_wh                                        as register_wh,
  greatest(0, coalesce(r.energy_wh, s.meter_start_wh) - s.meter_start_wh)
                                                     as delivered_wh,
  r.power_w,
  r.soc,
  m.energy_kwh,
  m.energy_amount,
  m.session_fee,
  m.idle_min,
  m.idle_accrued_min,
  m.idle_amount,
  m.total,
  (r.taken_at is null or now() - r.taken_at > interval '90 seconds') as stale
from sessions s
left join lateral (
  select mv.taken_at, mv.energy_wh, mv.power_w, mv.soc
  from meter_values mv
  where mv.session_id = s.id
  order by mv.taken_at desc
  limit 1
) r on true
cross join lateral price_session(
  greatest(0, coalesce(r.energy_wh, s.meter_start_wh) - s.meter_start_wh)::bigint,
  s.idle_seconds,
  s.idle_accrued_seconds,
  s.tariff_id
) m
where s.state in ('starting', 'charging', 'suspended', 'finishing')
  and (s.driver_id = auth_driver_id()
       or auth_role() in ('operator', 'operations', 'owner'));

comment on view v_session_live is
  'The running figures for an open charge, priced by the same function that writes the bill. A driver sees only their own; operators, operations and owners see all. Read-only by grant.';

grant select on v_session_live to authenticated;
revoke insert, update, delete on v_session_live from anon, authenticated;
