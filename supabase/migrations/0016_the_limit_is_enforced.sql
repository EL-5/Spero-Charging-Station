-- ════════════════════════════════════════════════════════════════════════════
-- 0016 · THE CHARGE LIMIT ACTUALLY STOPS THE CHARGE
--
-- `drivers.charge_limit_pct` has been drawn on the gauge as a datum and used
-- for the "time to 80%" estimate since the first screen was built, and nothing
-- anywhere acted on it. Not the app, not the Edge Functions, not the gateway,
-- not the database. A driver who set 80% was charged to 100% and paid for it.
--
-- WHERE THE DECISION BELONGS. The stop has to travel over OCPP, so only the
-- gateway can issue it — but the gateway must not be the one deciding, or the
-- limit becomes a rule written in Python beside a copy of the driver's row.
-- The database already sees every reading as it lands, already knows whose
-- session it is, and is the only place that can decide once. So
-- shim_meter_value decides, records the decision, and returns it; the shim
-- obeys. The gateway holds no policy at all.
--
-- WHY A COLUMN AND NOT A FLAG IN MEMORY. Readings arrive every ten to sixty
-- seconds, so without a record the database would ask for a stop on every
-- reading until the charger got round to it — a queue of RemoteStops for one
-- charge. `stop_requested_at` is claimed by the same UPDATE that decides, so
-- exactly one reading can ever win, even if the shim is restarted mid-charge
-- or two frames arrive together.
-- ════════════════════════════════════════════════════════════════════════════

alter table sessions add column if not exists stop_requested_at timestamptz;

comment on column sessions.stop_requested_at is
  'When the database asked the gateway to stop this charge because the driver''s limit was reached. Claimed once; its presence is what stops a second request.';

-- ── the reading that decides ───────────────────────────────────────────────
create or replace function shim_meter_value(
  p_charge_point   text,
  p_connector      integer,
  p_transaction_id bigint,
  p_taken_at       timestamptz,
  p_energy_wh      bigint    default null,
  p_power_w        integer   default null,
  p_soc            smallint  default null,
  p_voltage_v      numeric   default null,
  p_current_a      numeric   default null,
  p_temp_c         numeric   default null,
  p_raw            jsonb     default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_session uuid;
  v_bay     text;
  v_conn    uuid;
  v_txn     bigint;
  v_limit   smallint;
begin
  if p_taken_at is null then
    raise exception 'a reading with no timestamp';
  end if;

  if p_taken_at > now() + interval '10 minutes' then
    return jsonb_build_object(
      'applied', false,
      'reason', format('reading timestamped %s, which is in the future - check the charger clock',
                       p_taken_at));
  end if;

  if p_transaction_id is not null then
    select id into v_session from sessions
    where ocpp_transaction_id = p_transaction_id;
  end if;

  if v_session is null then
    select c.id, c.bay_id into v_conn, v_bay
    from connectors c
    join chargers ch on ch.id = c.charger_id
    where ch.ocpp_identity = p_charge_point
      and c.ocpp_connector_id = p_connector;

    if not found then
      return jsonb_build_object(
        'applied', false,
        'reason', format('%s connector %s is not a bay in the estate',
                         p_charge_point, p_connector));
    end if;

    select s.id into v_session
    from sessions s
    where s.connector_id = v_conn
      and s.state in ('starting','charging','suspended','finishing')
    order by s.started_at desc
    limit 1;
  end if;

  if v_session is null then
    return jsonb_build_object(
      'applied', false,
      'reason', format('no session for transaction %s on %s connector %s yet',
                       coalesce(p_transaction_id::text, '(none)'),
                       p_charge_point, p_connector));
  end if;

  begin
    insert into meter_values (
      session_id, taken_at, received_at,
      energy_wh, power_w, soc, voltage_v, current_a, temp_c, raw)
    values (
      v_session, p_taken_at, now(),
      p_energy_wh, p_power_w, p_soc, p_voltage_v, p_current_a, p_temp_c,
      coalesce(p_raw, '{}'::jsonb))
    on conflict (session_id, taken_at) do nothing;
  exception
    when others then
      return jsonb_build_object(
        'applied', false, 'session_id', v_session,
        'reason', format('refused: %s', sqlerrm));
  end;

  update sessions
     set last_meter_at = greatest(coalesce(last_meter_at, p_taken_at), p_taken_at)
   where id = v_session;

  -- ── has this charge reached the driver's limit? ──────────────────────────
  -- One UPDATE decides and claims. A session with no transaction id yet cannot
  -- be stopped over OCPP, so it is not claimed either — the next reading, which
  -- will carry one, decides instead. Asking for a stop we cannot issue would
  -- burn the one chance to ask.
  if p_soc is not null then
    update sessions s
       set stop_requested_at = now()
      from drivers d
     where s.id = v_session
       and d.id = s.driver_id
       and s.stop_requested_at is null
       and s.ocpp_transaction_id is not null
       and d.charge_limit_pct is not null
       and p_soc >= d.charge_limit_pct
    returning s.ocpp_transaction_id, d.charge_limit_pct into v_txn, v_limit;
  end if;

  return jsonb_build_object(
    'applied',      true,
    'session_id',   v_session,
    'taken_at',     p_taken_at,
    'stop_now',     v_txn is not null,
    'transaction_id', v_txn,
    'charge_point', p_charge_point,
    'reason_stop',  case when v_txn is not null
                         then format('state of charge %s%% reached the driver''s %s%% limit',
                                     p_soc, v_limit)
                    end);
end $$;

comment on function shim_meter_value is
  'The gateway reports one reading. Stores it, moves the session''s clock, and decides — once — whether the driver''s charge limit has been reached. The gateway obeys the answer; it holds no policy of its own.';

revoke execute on function shim_meter_value(text, integer, bigint, timestamptz, bigint, integer, smallint, numeric, numeric, numeric, jsonb)
  from public, anon, authenticated;
grant execute on function shim_meter_value(text, integer, bigint, timestamptz, bigint, integer, smallint, numeric, numeric, numeric, jsonb)
  to service_role;

-- ── so the app can say so rather than guess ────────────────────────────────
-- stop_requested_at is APPENDED at the end rather than placed beside the
-- session's other fields where it reads better. `create or replace view` can
-- only add columns at the end; getting a tidier column order would mean
-- dropping a live view, which is a destructive statement for a cosmetic gain.
-- Column order in a view nobody selects by position is worth nothing. Not
-- dropping a live view is worth something.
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
  (r.taken_at is null or now() - r.taken_at > interval '90 seconds') as stale,
  s.stop_requested_at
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

grant select on v_session_live to authenticated;
revoke insert, update, delete on v_session_live from anon, authenticated;

-- ── proved against the live database before any hardware ran ───────────────
-- A test session (SPR-T1, is_test) on a free bay, driven through the real
-- function:
--
--   55% → stop_now false
--   80% → stop_now true, transaction 9001, "state of charge 80% reached the
--         driver's 80% limit"
--   85% → stop_now FALSE — the claim is already taken, so no second stop is
--         ever asked for however many readings follow
--
-- v_session_live returned 0 rows to a caller who is neither that driver nor
-- staff. The running figure read GHS 156.00 (28.000 kWh x 5.50 + 2.00) and the
-- receipt the close trigger then wrote read GHS 156.00. One function, one
-- figure.
