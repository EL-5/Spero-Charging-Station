-- ════════════════════════════════════════════════════════════════════════════
-- SPERO Charge — 0003_functions.sql — the only ways a write happens.
--
-- 0002_rls.sql grants staff no INSERT, UPDATE or DELETE on anything, and its
-- comments promise four functions that did not yet exist. These are those
-- functions. Each one:
--
--   • runs SECURITY DEFINER with a pinned search_path, because the caller is
--     deliberately not allowed to write the tables it touches;
--   • resolves WHO is calling from auth_staff_id() / auth_role(), never from an
--     argument, so a caller cannot act as someone else;
--   • reads its money limit from roles.refund_limit / roles.credit_limit, so
--     ADMIN-SIMPLIFY §7 is enforced from the same row the console prints;
--   • writes its own audit_log row in the same transaction as the thing it did,
--     so an action and its record cannot come apart.
--
-- The amounts in §7: Operator GHS 50, Operations GHS 500, Finance and Owner
-- unlimited, Technician and site host none at all.
--
-- authorise_charge() is different: it answers the OCPP gateway, not a person,
-- and is granted to service_role only.
-- ════════════════════════════════════════════════════════════════════════════

-- ─────────────────────────── who is calling, strictly ───────────────────────
-- Every function below starts here. A caller who is not active staff gets no
-- further than this line.
create function require_staff() returns staff
language plpgsql stable security definer set search_path = public, pg_catalog as $$
declare s staff;
begin
  select * into s from staff where auth_uid = auth.uid() and state = 'active';
  if not found then
    raise exception 'not signed in as active staff'
      using errcode = '42501';
  end if;
  return s;
end $$;
comment on function require_staff is 'The caller''s staff row, or a refusal. The single front door of every write in this file.';

-- The limit for one kind of money movement, from the roles table. Null in the
-- table means unlimited; zero rows back means the role may not do it at all.
create function money_limit(p_role staff_role, p_kind text)
returns numeric
language sql stable security definer set search_path = public, pg_catalog as $$
  select case p_kind
           when 'refund' then refund_limit
           when 'credit' then credit_limit
         end
  from roles where key = p_role
$$;

-- A role is allowed to move money at all only if §7 gives it a column. The
-- technician and the site host have null in BOTH columns and no Money rail, so
-- they are named here rather than inferred from a null that also means
-- "unlimited" for finance and the owner.
create function may_move_money(p_role staff_role) returns boolean
language sql immutable as $$
  select p_role in ('operator','operations','finance','owner')
$$;

-- ═══════════════════════════ crediting a wallet ═════════════════════════════
-- Goodwill, a gesture, a correction in the driver's favour that is not tied to
-- one charge. It needs a reason in words, because "credit GHS 400, no memo" is
-- how money leaves a business quietly.
create function credit_wallet(p_driver uuid, p_amount numeric, p_memo text)
returns bigint
language plpgsql security definer set search_path = public, pg_catalog as $$
declare
  me      staff;
  v_limit numeric;
  v_wallet uuid;
  v_id    bigint;
begin
  me := require_staff();

  if p_amount is null or p_amount <= 0 then
    raise exception 'a credit must be a positive amount of GHS';
  end if;
  if p_memo is null or btrim(p_memo) = '' then
    raise exception 'a credit needs a reason in words';
  end if;
  if not may_move_money(me.role) then
    raise exception '% may not credit a wallet', me.role using errcode = '42501';
  end if;

  v_limit := money_limit(me.role, 'credit');
  if v_limit is not null and p_amount > v_limit then
    raise exception '% may credit at most GHS % — GHS % needs a higher role',
      me.role, v_limit, p_amount using errcode = '42501';
  end if;

  select id into v_wallet from wallets where driver_id = p_driver;
  if not found then raise exception 'driver % has no wallet', p_driver; end if;

  insert into wallet_movements (wallet_id, kind, amount_in, staff_id, memo)
  values (v_wallet, 'credit', round(p_amount, 2), me.id, btrim(p_memo))
  returning id into v_id;

  insert into audit_log (actor_staff, actor_label, role_at_time, action, target,
                         after, reference)
  values (me.id, me.name, me.role, 'money.credit',
          (select coalesce(first_name || ' ' || last_name, msisdn)
             from drivers where id = p_driver),
          jsonb_build_object('amount', round(p_amount, 2), 'memo', btrim(p_memo),
                             'movement_id', v_id),
          'GHS ' || to_char(round(p_amount, 2), 'FM999G999D00'));
  return v_id;
end $$;
comment on function credit_wallet is 'Put money into a driver''s wallet within the caller''s §7 limit, with a reason, and log it. Operator 50, Operations 500, Finance and Owner unlimited.';

-- ══════════════════════════ refunding one charge ════════════════════════════
-- A refund is always ABOUT a charge, so it takes the session rather than the
-- driver, cannot exceed what that charge actually cost, and cannot be paid
-- twice for the same charge.
create function refund_session(p_session uuid, p_amount numeric, p_memo text)
returns bigint
language plpgsql security definer set search_path = public, pg_catalog as $$
declare
  me        staff;
  v_limit   numeric;
  s         record;
  v_total   numeric;
  v_already numeric;
  v_wallet  uuid;
  v_id      bigint;
begin
  me := require_staff();

  if p_amount is null or p_amount <= 0 then
    raise exception 'a refund must be a positive amount of GHS';
  end if;
  if p_memo is null or btrim(p_memo) = '' then
    raise exception 'a refund needs a reason in words';
  end if;
  if not may_move_money(me.role) then
    raise exception '% may not refund a charge', me.role using errcode = '42501';
  end if;

  v_limit := money_limit(me.role, 'refund');
  if v_limit is not null and p_amount > v_limit then
    raise exception '% may refund at most GHS % — GHS % needs a higher role',
      me.role, v_limit, p_amount using errcode = '42501';
  end if;

  select s2.id, s2.reference, s2.driver_id, sc.total
    into s
  from sessions s2
  join session_charges sc on sc.session_id = s2.id
  where s2.id = p_session;
  if not found then
    raise exception 'session % is not a closed charge with a total to refund', p_session;
  end if;
  if s.driver_id is null then
    raise exception 'charge % was not a driver''s, so there is nobody to refund', s.reference;
  end if;
  v_total := s.total;

  select coalesce(sum(amount_in), 0) into v_already
  from wallet_movements
  where session_id = p_session and kind = 'refund';

  if v_already + p_amount > v_total then
    raise exception
      'charge % cost GHS %, GHS % is already refunded — GHS % more would overpay it',
      s.reference, v_total, v_already, round(p_amount, 2);
  end if;

  select id into v_wallet from wallets where driver_id = s.driver_id;

  insert into wallet_movements (wallet_id, kind, amount_in, session_id, staff_id, memo)
  values (v_wallet, 'refund', round(p_amount, 2), p_session, me.id, btrim(p_memo))
  returning id into v_id;

  insert into audit_log (actor_staff, actor_label, role_at_time, action, target,
                         before, after, reference)
  values (me.id, me.name, me.role, 'money.refund', s.reference,
          jsonb_build_object('charge_total', v_total, 'already_refunded', v_already),
          jsonb_build_object('amount', round(p_amount, 2), 'memo', btrim(p_memo),
                             'movement_id', v_id),
          'GHS ' || to_char(round(p_amount, 2), 'FM999G999D00'));
  return v_id;
end $$;
comment on function refund_session is 'Refund part or all of one charge, never more than it cost and never twice, within the caller''s §7 limit.';

-- ════════════════════ ending a charge by hand, Operations ═══════════════════
-- ADMIN-UX B3: a live row is never edited. When a charger stops answering with
-- a session still open, Operations ends it against THE LAST METER READING —
-- never a typed figure — and the close trigger prices it exactly as a normal
-- charge. Everything about it is marked reconstructed so nobody later mistakes
-- it for a clean stop.
create function close_session_manually(p_session uuid, p_reason text)
returns uuid
language plpgsql security definer set search_path = public, pg_catalog as $$
declare
  me       staff;
  s        record;
  v_wh     bigint;
  v_at     timestamptz;
  v_wallet uuid;
  v_total  numeric;
begin
  me := require_staff();

  if me.role not in ('operations','owner') then
    raise exception '% may not end a charge by hand — that is Operations''', me.role
      using errcode = '42501';
  end if;
  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'ending a charge by hand needs a reason in words';
  end if;

  select * into s from sessions where id = p_session for update;
  if not found then raise exception 'no such session %', p_session; end if;
  if s.state in ('closed','aborted') then
    raise exception 'charge % is already %', s.reference, s.state;
  end if;

  -- the last thing the meter actually said, which is the only honest stop figure
  select energy_wh, taken_at into v_wh, v_at
  from meter_values
  where session_id = p_session and energy_wh is not null
  order by taken_at desc limit 1;

  if v_wh is null then
    -- no evidence at all: close at zero energy rather than invent a reading
    v_wh := s.meter_start_wh;
    v_at := coalesce(s.last_meter_at, s.started_at);
  end if;

  update sessions
     set state           = 'closed',
         ended_at        = v_at,
         meter_stop_wh   = v_wh,
         stop_reason     = 'ManualClose',
         reconstructed   = true,
         closed_by_staff = me.id,
         close_reason    = btrim(p_reason)
   where id = p_session;
  -- the close trigger has now written session_charges from the tariff in force
  -- at start; read the money back rather than computing it a second time
  select total into v_total from session_charges where session_id = p_session;

  if s.driver_id is not null and v_total > 0 then
    select id into v_wallet from wallets where driver_id = s.driver_id;
    insert into wallet_movements (wallet_id, occurred_at, kind, amount_out,
                                  session_id, memo)
    values (v_wallet, greatest(v_at, (select coalesce(max(occurred_at), v_at)
                                        from wallet_movements where wallet_id = v_wallet)),
            'charge', v_total, p_session, 'Charge ' || s.reference || ' (ended by hand)');
  end if;

  insert into audit_log (actor_staff, actor_label, role_at_time, action, target,
                         before, after, reference)
  values (me.id, me.name, me.role, 'session.close_manual', s.reference,
          jsonb_build_object('state', s.state, 'meter_start_wh', s.meter_start_wh),
          jsonb_build_object('meter_stop_wh', v_wh, 'ended_at', v_at,
                             'total', v_total, 'reason', btrim(p_reason)),
          round(v_wh - s.meter_start_wh) || ' Wh');
  return p_session;
end $$;
comment on function close_session_manually is 'Operations ends a charge the charger never closed, billed at the last meter reading and marked reconstructed. Never a typed figure.';

-- ═══════════════════ what the gateway asks before a charge ══════════════════
-- Called on OCPP Authorize and again on StartTransaction. It answers in the
-- vocabulary OCPP 1.6 understands — Accepted, Blocked, Invalid, Expired — and
-- adds a sentence of plain English for the app and the console.
--
-- The balance a driver needs to begin is DERIVED from the price, not typed: the
-- session fee plus five kWh of energy at the tariff in force. At the Standard
-- price that is 2.00 + 27.50 = GHS 29.50.
create function authorise_charge(p_id_tag text, p_bay_id text default null)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_catalog as $$
declare
  d        drivers;
  v_bal    numeric;
  v_floor  numeric;
  v_need   numeric;
  v_tariff tariffs;
begin
  select * into d from drivers where ocpp_id_tag = p_id_tag;
  if not found then
    return jsonb_build_object('status','Invalid',
      'reason','That card or tag is not registered.');
  end if;

  if d.state = 'blocked' then
    return jsonb_build_object('status','Blocked','driver_id', d.id,
      'reason', coalesce(d.blocked_reason, 'This account is blocked.'));
  end if;
  if d.state in ('deleted') then
    return jsonb_build_object('status','Expired','driver_id', d.id,
      'reason','This account is closed.');
  end if;

  select w.balance, w.overdraft_floor into v_bal, v_floor
    from wallets w where w.driver_id = d.id;
  if not found then
    return jsonb_build_object('status','Blocked','driver_id', d.id,
      'reason','This account has no wallet.');
  end if;

  -- the price this bay charges right now, so the figure matches what the driver
  -- was quoted rather than some global default
  select t.* into v_tariff
  from connector_tariffs ct
  join tariffs t on t.id = ct.tariff_id
  join connectors c on c.id = ct.connector_id
  where (p_bay_id is null or c.bay_id = p_bay_id)
    and ct.during @> now() and t.state = 'published'
  order by t.effective_from desc limit 1;

  if not found then
    select * into v_tariff from tariffs
     where state = 'published' order by effective_from desc limit 1;
  end if;
  if not found then
    return jsonb_build_object('status','Blocked','driver_id', d.id,
      'reason','There is no published price for this bay.');
  end if;

  v_need := round(v_tariff.session_fee + 5 * v_tariff.energy_per_kwh, 2);

  if v_bal + v_floor < v_need then
    return jsonb_build_object('status','Blocked','driver_id', d.id,
      'balance', v_bal, 'needed', v_need,
      'reason', 'Top up to at least GHS ' || to_char(v_need, 'FM999G999D00')
                || ' to start a charge. The wallet holds GHS '
                || to_char(v_bal, 'FM999G999D00') || '.');
  end if;

  return jsonb_build_object('status','Accepted','driver_id', d.id,
    'id_tag', d.ocpp_id_tag, 'balance', v_bal, 'needed', v_need,
    'tariff_id', v_tariff.id,
    'reason','Ready to charge.');
end $$;
comment on function authorise_charge is 'The gateway''s question before a charge: may this tag start, and if not, why in plain English. The minimum balance is derived from the tariff, never typed.';

-- ═════════════════════════════════ grants ══════════════════════════════════
-- Nothing here is executable by the public, and authorise_charge answers only
-- the gateway.
revoke all on function require_staff(), money_limit(staff_role, text),
                      may_move_money(staff_role),
                      credit_wallet(uuid, numeric, text),
                      refund_session(uuid, numeric, text),
                      close_session_manually(uuid, text),
                      authorise_charge(text, text)
  from public;

grant execute on function credit_wallet(uuid, numeric, text),
                          refund_session(uuid, numeric, text),
                          close_session_manually(uuid, text)
  to authenticated, service_role;

grant execute on function authorise_charge(text, text) to service_role;

-- require_staff and the two limit helpers are internal: they are called by the
-- functions above, which run as their owner, so no role needs them directly.
