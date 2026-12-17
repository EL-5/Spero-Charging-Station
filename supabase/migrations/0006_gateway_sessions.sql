-- ════════════════════════════════════════════════════════════════════════════
-- SPERO Charge — 0006_gateway_sessions.sql — close the two-database gap by
-- pushing, not pulling.
--
-- THE PROBLEM THIS FIXES. SteVe keeps its own MariaDB; this Postgres is the
-- system of record. They can disagree, and sync-steve was written to find the
-- disagreement — by CALLING the gateway. That cannot work. The gateway lives on
-- a forecourt network behind NAT, with no inbound route from Supabase, now or
-- in production. A reconciliation pass that can never run is not a safeguard,
-- it is a note saying somebody should write one.
--
-- The shim already reaches Supabase outbound — that is how shim_bay_state
-- mirrors every StatusNotification within a second or two. Reconciliation goes
-- the same way: the shim is the only component that can see both databases, so
-- it is the one that compares them and pushes what is missing.
--
--   sync-steve (pull)   Supabase ──X──▶ gateway     needs inbound. Never ran.
--   the shim   (push)   gateway  ─────▶ Supabase    the path that already works.
--
-- Two things are added:
--
--   shim_session_upsert()  the gateway reports one charge, opened or closed.
--                          It NEVER prices anything: a closed session is
--                          written with the gateway's own meter readings and
--                          0001's close trigger computes the money from the
--                          tariff in force at start, exactly as for a charge
--                          that arrived live. One code path for money.
--
--   gateway_status         one row the shim keeps current, so "when did the
--                          gateway last agree with us, and about how much" is
--                          a query rather than a log file on someone's Mac.
--                          Drift becomes visible in the system of record.
-- ════════════════════════════════════════════════════════════════════════════

-- ─────────────────── one charge, as the gateway sees it ─────────────────────
create function shim_session_upsert(
  p_charge_point   text,
  p_connector      int,
  p_transaction_id bigint,
  p_id_tag         text,
  p_started_at     timestamptz,
  p_meter_start_wh bigint,
  p_ended_at       timestamptz default null,
  p_meter_stop_wh  bigint default null,
  p_stop_reason    text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_catalog as $$
declare
  v_conn    record;
  v_driver  uuid;
  v_tariff  uuid;
  v_have    record;
  v_ref     text;
begin
  if p_transaction_id is null then
    raise exception 'a charge with no transaction id';
  end if;

  select c.id, c.charger_id, c.site_id, c.bay_id
    into v_conn
  from connectors c
  join chargers ch on ch.id = c.charger_id
  where ch.ocpp_identity = p_charge_point
    and c.ocpp_connector_id = p_connector;

  if not found then
    -- A unit being commissioned is in the gateway before it is a bay here.
    -- Reported, never invented.
    return jsonb_build_object('applied', false, 'reason',
      format('%s connector %s is not a bay in the estate', p_charge_point, p_connector));
  end if;

  select s.id, s.state, s.reference into v_have
  from sessions s
  where s.charger_id = v_conn.charger_id
    and s.ocpp_transaction_id = p_transaction_id;

  -- ── it is already here ────────────────────────────────────────────────────
  if found then
    if v_have.state in ('closed','aborted') then
      return jsonb_build_object('applied', false, 'reason', 'already closed',
                                'reference', v_have.reference);
    end if;
    if p_ended_at is null or p_meter_stop_wh is null then
      return jsonb_build_object('applied', false, 'reason', 'still running on both sides',
                                'reference', v_have.reference);
    end if;
    -- we show it open and the gateway has stopped it. Close it on the
    -- gateway's readings; the trigger prices it.
    update sessions
       set state         = 'closed',
           ended_at      = p_ended_at,
           meter_stop_wh = p_meter_stop_wh,
           stop_reason   = coalesce(p_stop_reason, 'Reconciled'),
           reconstructed = true
     where id = v_have.id;
    return jsonb_build_object('applied', true, 'action', 'closed',
                              'reference', v_have.reference,
                              'total', (select total from session_charges
                                         where session_id = v_have.id));
  end if;

  -- ── a charge we never saw begin ───────────────────────────────────────────
  select d.id into v_driver from drivers d where d.ocpp_id_tag = p_id_tag;

  -- the price that bay charged WHEN IT BEGAN, never today's price
  select ct.tariff_id into v_tariff
  from connector_tariffs ct
  join tariffs t on t.id = ct.tariff_id
  where ct.connector_id = v_conn.id
    and ct.during @> p_started_at
    and t.state = 'published'
  order by t.effective_from desc
  limit 1;

  if v_tariff is null then
    return jsonb_build_object('applied', false, 'reason',
      format('%s had no published price at %s', v_conn.bay_id, p_started_at));
  end if;

  v_ref := 'SPR-R' || p_transaction_id;

  begin
    insert into sessions (
      reference, connector_id, charger_id, site_id, driver_id, id_tag,
      ocpp_transaction_id, tariff_id, started_at, meter_start_wh,
      ended_at, meter_stop_wh, stop_reason, last_meter_at,
      state, reconstructed)
    values (
      v_ref, v_conn.id, v_conn.charger_id, v_conn.site_id, v_driver, p_id_tag,
      p_transaction_id, v_tariff, p_started_at, p_meter_start_wh,
      p_ended_at, p_meter_stop_wh, p_stop_reason, p_ended_at,
      (case when p_ended_at is not null then 'closed' else 'charging' end)::session_state,
      true);
  exception
    when exclusion_violation then
      -- That bay already has a session covering this time. Two sources
      -- describing one bay differently is a thing for a person to read.
      return jsonb_build_object('applied', false, 'reason',
        format('%s already has a charge covering %s', v_conn.bay_id, p_started_at),
        'disagreement', true);
    when unique_violation then
      return jsonb_build_object('applied', false, 'reason',
        format('reference %s or that transaction id is already taken', v_ref),
        'disagreement', true);
  end;

  return jsonb_build_object(
    'applied', true,
    'action', case when p_ended_at is not null then 'created closed' else 'created open' end,
    'reference', v_ref, 'bay_id', v_conn.bay_id,
    'driver_known', v_driver is not null,
    'total', (select total from session_charges sc
               join sessions s on s.id = sc.session_id where s.reference = v_ref));
end $$;
comment on function shim_session_upsert is 'The gateway reports one charge. Creates or closes it from the gateway''s own meter readings and lets the close trigger price it. Never prices, never forces a conflict, never invents a bay.';

-- ──────────────── when the two databases last agreed ────────────────────────
-- One row. The console reads it to answer "is the gateway talking to us, and
-- did it find anything it could not reconcile" without anyone opening a log.
create table gateway_status (
  id                  boolean primary key default true check (id),
  gateway             text,
  last_seen_at        timestamptz,
  last_reconcile_at   timestamptz,
  transactions_seen   int not null default 0,
  sessions_created    int not null default 0,
  sessions_closed     int not null default 0,
  disagreements       int not null default 0,
  disagreement_notes  text[] not null default '{}',
  mirror_written      bigint not null default 0,
  mirror_dropped      bigint not null default 0,
  note                text
);
comment on table gateway_status is 'One row: when the gateway last reported, what it reconciled, and what it could not. A non-zero disagreement count is an incident, not a statistic.';

insert into gateway_status (id) values (true);

alter table gateway_status enable row level security;

-- Everyone who may see the estate at all may see whether it is talking to us.
-- There is nothing in here about a driver or an amount.
create policy gateway_status_read on gateway_status for select to authenticated
using (auth_role() is not null);

grant select on gateway_status to authenticated;

create function shim_heartbeat(
  p_gateway          text,
  p_transactions     int default 0,
  p_created          int default 0,
  p_closed           int default 0,
  p_disagreements    int default 0,
  p_notes            text[] default '{}',
  p_mirror_written   bigint default 0,
  p_mirror_dropped   bigint default 0,
  p_note             text default null
) returns void
language sql security definer set search_path = public, pg_catalog as $$
  update gateway_status
     set gateway            = p_gateway,
         last_seen_at       = now(),
         last_reconcile_at  = now(),
         transactions_seen  = p_transactions,
         sessions_created   = p_created,
         sessions_closed    = p_closed,
         disagreements      = p_disagreements,
         disagreement_notes = p_notes,
         mirror_written     = p_mirror_written,
         mirror_dropped     = p_mirror_dropped,
         note               = p_note
   where id;
$$;
comment on function shim_heartbeat is 'The gateway says it is alive and what its last reconciliation found.';

revoke all on function shim_session_upsert(text, int, bigint, text, timestamptz,
                                            bigint, timestamptz, bigint, text) from public;
revoke all on function shim_heartbeat(text, int, int, int, int, text[], bigint, bigint, text)
  from public;
grant execute on function shim_session_upsert(text, int, bigint, text, timestamptz,
                                               bigint, timestamptz, bigint, text)
  to service_role;
grant execute on function shim_heartbeat(text, int, int, int, int, text[], bigint, bigint, text)
  to service_role;

-- ──────────────────────── is the gateway still there ────────────────────────
-- A gateway that stopped talking looks exactly like a quiet forecourt, which is
-- the failure that hurts: every bay reads as it did when the gateway died.
create view v_gateway_health with (security_invoker = true) as
select gateway,
       last_seen_at,
       round(extract(epoch from (now() - last_seen_at)))::int as seconds_since,
       case
         when last_seen_at is null                            then 'never reported'
         when now() - last_seen_at > interval '10 minutes'    then 'silent'
         when now() - last_seen_at > interval '2 minutes'     then 'late'
         else 'current'
       end                                                    as state,
       transactions_seen, sessions_created, sessions_closed,
       disagreements, disagreement_notes,
       mirror_written, mirror_dropped
from gateway_status;

grant select on v_gateway_health to authenticated;
