-- ════════════════════════════════════════════════════════════════════════════
-- 0012 · THE READINGS, MIRRORED AS THEY GO PAST
--
-- Every live figure in the driver app has been a dash since the first screen
-- was built. The reason was never the app and never this table: it was that
-- nothing wrote to it. `meter_values` has existed since 0001, has been in the
-- realtime publication since 0008, and has had the policy that lets a driver
-- read their own session's readings since 0008 too. The app subscribes to it
-- already. It has simply always been empty until a session closed.
--
-- The gateway shim sits between the chargers and SteVe and sees every OCPP
-- frame on the way past — MeterValues included. It was already offering them
-- to its mirror queue and the mirror was already throwing them away. This
-- migration gives it somewhere to put them.
--
-- WHAT THIS DOES NOT DO. It does not price anything, it does not close a
-- session, and it does not move `energy_wh`. A charge is still opened and
-- closed by SteVe's own StartTransaction and StopTransaction, reconciled by
-- shim_session_upsert, and priced once by 0001's close trigger from the tariff
-- in force at the start. One code path for money, in the database. These rows
-- are evidence and a live reading, and nothing else reads them for a bill.
-- ════════════════════════════════════════════════════════════════════════════

-- ──────────────────── somewhere for next year's rows to go ─────────────────
-- 0001 created partitions to the end of January 2027. An insert past the last
-- partition does not round down or warn — it fails. A charge on the first of
-- February would have been refused by the database with the charger happily
-- delivering power into it.
create table if not exists meter_values_2027_02 partition of meter_values
  for values from ('2027-02-01 00:00+00') to ('2027-03-01 00:00+00');
create table if not exists meter_values_2027_03 partition of meter_values
  for values from ('2027-03-01 00:00+00') to ('2027-04-01 00:00+00');
create table if not exists meter_values_2027_04 partition of meter_values
  for values from ('2027-04-01 00:00+00') to ('2027-05-01 00:00+00');
create table if not exists meter_values_2027_05 partition of meter_values
  for values from ('2027-05-01 00:00+00') to ('2027-06-01 00:00+00');
create table if not exists meter_values_2027_06 partition of meter_values
  for values from ('2027-06-01 00:00+00') to ('2027-07-01 00:00+00');
create table if not exists meter_values_2027_07 partition of meter_values
  for values from ('2027-07-01 00:00+00') to ('2027-08-01 00:00+00');
create table if not exists meter_values_2027_08 partition of meter_values
  for values from ('2027-08-01 00:00+00') to ('2027-09-01 00:00+00');
create table if not exists meter_values_2027_09 partition of meter_values
  for values from ('2027-09-01 00:00+00') to ('2027-10-01 00:00+00');
create table if not exists meter_values_2027_10 partition of meter_values
  for values from ('2027-10-01 00:00+00') to ('2027-11-01 00:00+00');
create table if not exists meter_values_2027_11 partition of meter_values
  for values from ('2027-11-01 00:00+00') to ('2027-12-01 00:00+00');
create table if not exists meter_values_2027_12 partition of meter_values
  for values from ('2027-12-01 00:00+00') to ('2028-01-01 00:00+00');

-- And a way to roll the next one without hand-writing the bounds, so the job
-- of keeping ahead of the calendar is a call rather than a migration.
create or replace function meter_values_add_month(p_month date)
returns text
language plpgsql security definer set search_path = public, pg_catalog as $$
declare
  v_from date := date_trunc('month', p_month)::date;
  v_to   date := (date_trunc('month', p_month) + interval '1 month')::date;
  v_name text := format('meter_values_%s', to_char(v_from, 'YYYY_MM'));
begin
  if to_regclass(v_name) is not null then
    return v_name || ' already exists';
  end if;
  execute format(
    'create table %I partition of meter_values for values from (%L) to (%L)',
    v_name, v_from, v_to);
  return 'created ' || v_name;
end $$;
comment on function meter_values_add_month is
  'Create the monthly partition that covers the given date, if it is not there already. Operations runs this ahead of the calendar; an insert past the last partition fails outright.';

revoke all on function meter_values_add_month(date) from public;
grant execute on function meter_values_add_month(date) to service_role;


-- ───────────────────────── one reading, as it arrives ───────────────────────
create or replace function shim_meter_value(
  p_charge_point   text,
  p_connector      int,
  p_transaction_id bigint,
  p_taken_at       timestamptz,
  p_energy_wh      bigint   default null,
  p_power_w        int      default null,
  p_soc            smallint default null,
  p_voltage_v      numeric  default null,
  p_current_a      numeric  default null,
  p_temp_c         numeric  default null,
  p_raw            jsonb    default '{}'::jsonb
) returns jsonb
language plpgsql security definer set search_path = public, pg_catalog as $$
declare
  v_session uuid;
  v_bay     text;
  v_conn    uuid;
begin
  if p_taken_at is null then
    raise exception 'a reading with no timestamp';
  end if;

  -- A reading in the future is a charger with a wrong clock, and it would sit
  -- at the head of the session for ever because every later reading is older.
  if p_taken_at > now() + interval '10 minutes' then
    return jsonb_build_object(
      'applied', false,
      'reason', format('reading timestamped %s, which is in the future — check the charger clock',
                       p_taken_at));
  end if;

  -- 1 · BY TRANSACTION. SteVe owns the transaction id and shim_session_upsert
  --     carries it across, so this is the answer whenever the session has been
  --     reconciled.
  if p_transaction_id is not null then
    select id into v_session from sessions
    where ocpp_transaction_id = p_transaction_id;
  end if;

  -- 2 · BY BAY. A charger sends its first MeterValues within seconds of
  --     plugging in, which can be before reconciliation has brought the
  --     session over. The open session on that bay is the same charge.
  if v_session is null then
    select c.id, c.bay_id into v_conn, v_bay
    from connectors c
    join chargers ch on ch.id = c.charger_id
    where ch.ocpp_identity = p_charge_point
      and c.ocpp_connector_id = p_connector;

    if not found then
      -- Not an error: a unit being commissioned is in SteVe before it is a bay
      -- here, exactly as in shim_bay_state.
      return jsonb_build_object(
        'applied', false,
        'reason', format('%s connector %s is not a bay in the estate',
                         p_charge_point, p_connector));
    end if;

    -- An open session is one of four states; there is no state called 'open'.
    -- 0001 line 382 names the same four, and so does the app's own OPEN list.
    select s.id into v_session
    from sessions s
    where s.connector_id = v_conn
      and s.state in ('starting','charging','suspended','finishing')
    order by s.started_at desc
    limit 1;
  end if;

  if v_session is null then
    -- The charge has not been reconciled yet. Saying so is the whole answer:
    -- the shim reconciles every minute and the next reading will land.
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
      -- The monotonic trigger refuses a register that falls, which is a bug in
      -- the charger or a replayed frame. Either way it must never reach a bill
      -- and must never stop the gateway: it is reported and dropped.
      return jsonb_build_object(
        'applied', false, 'session_id', v_session,
        'reason', format('refused: %s', sqlerrm));
  end;

  -- The session's own clock, which is what every staleness notice on every
  -- screen is measured against.
  update sessions
     set last_meter_at = greatest(coalesce(last_meter_at, p_taken_at), p_taken_at)
   where id = v_session;

  return jsonb_build_object('applied', true, 'session_id', v_session,
                            'taken_at', p_taken_at);
end $$;
comment on function shim_meter_value is
  'The gateway reports one reading from a charger. Resolves the session by SteVe''s transaction id, or by the open session on that bay when reconciliation has not caught up. Never prices, never closes, never invents a bay.';

revoke all on function shim_meter_value(text, int, bigint, timestamptz, bigint, int,
                                        smallint, numeric, numeric, numeric, jsonb)
  from public;
grant execute on function shim_meter_value(text, int, bigint, timestamptz, bigint, int,
                                           smallint, numeric, numeric, numeric, jsonb)
  to service_role;
