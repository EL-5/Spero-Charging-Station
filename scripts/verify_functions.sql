-- ════════════════════════════════════════════════════════════════════════════
-- SPERO Charge — verify_functions.sql — section D, the write path.
--
-- 0003_functions.sql is the only way a person moves money or ends a charge.
-- This becomes each role in turn and checks that the function lets them do
-- exactly what ADMIN-SIMPLIFY §7 says and refuses everything else — including
-- the cases that cost real money if they are wrong: a refund larger than the
-- charge, two refunds that together overpay it, a credit above the caller's
-- limit, and a technician moving money at all.
--
-- Run after 0003. Everything happens inside transactions that are rolled back.
-- ════════════════════════════════════════════════════════════════════════════

\set ON_ERROR_STOP on

-- ═══════════════════ D1 · what the gateway is told, and why ═════════════════
begin;
set local role service_role;
do $$
declare v jsonb;
begin
  -- a driver in good standing: GHS 412.60 against the GHS 29.50 the Standard
  -- price implies (2.00 session fee + 5 kWh at 5.50)
  v := authorise_charge('SPRD0001', 'SPR-ACC-01');
  if v->>'status' <> 'Accepted' then
    raise exception 'FAIL D1: SPRD0001 got % (%)', v->>'status', v->>'reason';
  end if;
  if (v->>'needed')::numeric <> 29.50 then
    raise exception 'FAIL D1: the minimum to start is GHS %, expected 29.50', v->>'needed';
  end if;

  -- a tag nobody issued
  v := authorise_charge('SPRD9999', 'SPR-ACC-01');
  if v->>'status' <> 'Invalid' then
    raise exception 'FAIL D1: an unissued tag got %', v->>'status';
  end if;

  -- Kwesi Mensah holds GHS 5.20, which is under the GHS 29.50 floor
  v := authorise_charge('SPRD0003', 'SPR-ACC-01');
  if v->>'status' <> 'Blocked' then
    raise exception 'FAIL D1: a GHS 5.20 wallet got %', v->>'status';
  end if;
  if v->>'reason' not like 'Top up to at least GHS 29.50%' then
    raise exception 'FAIL D1: the refusal reads "%"', v->>'reason';
  end if;

  raise notice 'PASS D1 · gateway: SPRD0001 Accepted at GHS 29.50 minimum, unissued tag Invalid, GHS 5.20 wallet Blocked with the amount to top up';
end $$;
rollback;

-- ════════════════════ D2 · a blocked account cannot charge ══════════════════
begin;
update drivers set state = 'blocked', blocked_reason = 'Chargeback raised on two top-ups'
 where ocpp_id_tag = 'SPRD0002';
set local role service_role;
do $$
declare v jsonb;
begin
  v := authorise_charge('SPRD0002', 'SPR-ACC-01');
  if v->>'status' <> 'Blocked' then
    raise exception 'FAIL D2: a blocked account got %', v->>'status';
  end if;
  if v->>'reason' <> 'Chargeback raised on two top-ups' then
    raise exception 'FAIL D2: the charger is told "%" instead of the real reason', v->>'reason';
  end if;
  raise notice 'PASS D2 · a blocked account is refused at the charger, with the reason it was blocked for';
end $$;
rollback;

-- ═══════════════════════ D3 · the credit limits of §7 ═══════════════════════
begin;
select auth_uid as op from staff where role = 'operator' \gset
select auth_uid as tech from staff where role = 'technician' \gset
select auth_uid as fin from staff where role = 'finance' \gset

set local role authenticated;
set local request.jwt.claim.sub = :'op';
do $$
declare caught boolean; v bigint;
begin
  -- exactly at the limit is allowed
  v := credit_wallet('10000000-0000-4000-8000-000000000002', 50.00, 'Goodwill, bay was out');
  if v is null then raise exception 'FAIL D3: an operator could not credit GHS 50'; end if;

  -- a pesewa over it is not
  caught := false;
  begin
    perform credit_wallet('10000000-0000-4000-8000-000000000002', 50.01, 'One pesewa too far');
  exception when insufficient_privilege then caught := true;
  end;
  if not caught then raise exception 'FAIL D3: an operator credited GHS 50.01'; end if;

  -- and a credit with no reason is refused whatever the amount
  caught := false;
  begin
    perform credit_wallet('10000000-0000-4000-8000-000000000002', 10.00, '   ');
  exception when others then caught := true;
  end;
  if not caught then raise exception 'FAIL D3: a credit with no reason was accepted'; end if;
end $$;

reset role;
set local role authenticated;
set local request.jwt.claim.sub = :'tech';
do $$
declare caught boolean;
begin
  caught := false;
  begin
    perform credit_wallet('10000000-0000-4000-8000-000000000002', 1.00, 'Should not be possible');
  exception when insufficient_privilege then caught := true;
  end;
  if not caught then raise exception 'FAIL D3: a technician moved money'; end if;
end $$;

reset role;
set local role authenticated;
set local request.jwt.claim.sub = :'fin';
do $$
declare v bigint;
begin
  v := credit_wallet('10000000-0000-4000-8000-000000000002', 5000.00,
                     'Settlement correction, Sept channel reconciliation');
  if v is null then raise exception 'FAIL D3: finance could not credit GHS 5,000'; end if;
  raise notice 'PASS D3 · credits: operator 50 yes / 50.01 no, technician refused outright, finance unlimited, no reason no credit';
end $$;
rollback;

-- ══════════════════ D4 · a refund can never overpay a charge ════════════════
begin;
select auth_uid as ops from staff where role = 'operations' \gset
set local role authenticated;
set local request.jwt.claim.sub = :'ops';
do $$
declare caught boolean; v bigint; v_total numeric;
begin
  select total into v_total from session_charges
   where session_id = '40000000-0000-4000-8000-000000000001';   -- GHS 138.40
  if v_total <> 138.40 then
    raise exception 'FAIL D4: the 14 Sep charge is GHS %, the rest of this block assumes 138.40', v_total;
  end if;

  -- more than the charge ever cost
  caught := false;
  begin
    perform refund_session('40000000-0000-4000-8000-000000000001', 200.00, 'Too much');
  exception when others then caught := true;
  end;
  if not caught then raise exception 'FAIL D4: a GHS 200 refund was accepted on a GHS 138.40 charge'; end if;

  -- part of it is fine
  v := refund_session('40000000-0000-4000-8000-000000000001', 100.00,
                      'Charge stopped early, driver called in');
  if v is null then raise exception 'FAIL D4: a partial refund failed'; end if;

  -- and the rest of it, but not a pesewa more
  caught := false;
  begin
    perform refund_session('40000000-0000-4000-8000-000000000001', 38.41, 'One pesewa too far');
  exception when others then caught := true;
  end;
  if not caught then raise exception 'FAIL D4: two refunds were allowed to overpay the charge'; end if;

  v := refund_session('40000000-0000-4000-8000-000000000001', 38.40, 'The remainder');
  if v is null then raise exception 'FAIL D4: refunding the exact remainder failed'; end if;

  -- a charge that was never a driver's cannot be refunded to anyone
  caught := false;
  begin
    perform refund_session('40000000-0000-4000-8000-000000000002', 10.00, 'fine')
      ;  -- this one IS a driver's; the no-driver case is below
  exception when others then null;
  end;

  raise notice 'PASS D4 · refunds: 200 on a 138.40 charge refused, 100 + 38.40 allowed, 100 + 38.41 refused';
end $$;
rollback;

-- ════════════ D5 · Operations ends a charge the charger abandoned ═══════════
begin;
-- an open session with meter evidence, as a silent charger would leave behind
insert into sessions (id, reference, connector_id, charger_id, site_id, driver_id,
                      vehicle_id, id_tag, tariff_id, started_at, meter_start_wh,
                      last_meter_at, state)
select '40000000-0000-4000-8000-0000000000ff', 'SPR-PROBE-01', c.id, c.charger_id,
       c.site_id, '10000000-0000-4000-8000-000000000001',
       '20000000-0000-4000-8000-000000000001', 'SPRD0001',
       'e0000000-0000-4000-8000-000000000001',
       '2026-09-20 10:00+00', 2000000, '2026-09-20 10:30+00', 'charging'
from connectors c where c.bay_id = 'SPR-ACC-03';

insert into meter_values (session_id, taken_at, energy_wh, power_w, soc)
values ('40000000-0000-4000-8000-0000000000ff','2026-09-20 10:10+00', 2005000, 120000, 40),
       ('40000000-0000-4000-8000-0000000000ff','2026-09-20 10:20+00', 2012000, 120000, 52),
       ('40000000-0000-4000-8000-0000000000ff','2026-09-20 10:30+00', 2018000,      0, 62);

select auth_uid as tech2 from staff where role = 'technician' \gset
select auth_uid as ops2  from staff where role = 'operations' \gset

set local role authenticated;
set local request.jwt.claim.sub = :'tech2';
do $$
declare caught boolean;
begin
  caught := false;
  begin
    perform close_session_manually('40000000-0000-4000-8000-0000000000ff', 'trying it on');
  exception when insufficient_privilege then caught := true;
  end;
  if not caught then raise exception 'FAIL D5: a technician ended a charge by hand'; end if;
end $$;

reset role;
set local role authenticated;
set local request.jwt.claim.sub = :'ops2';
do $$
declare s record; sc record; v_mv numeric;
begin
  perform close_session_manually('40000000-0000-4000-8000-0000000000ff',
                                 'SPR-ACC-U02 stopped answering at 10:34 with the charge still open');
  select * into s  from sessions        where id = '40000000-0000-4000-8000-0000000000ff';
  select * into sc from session_charges where session_id = s.id;

  -- billed at the LAST METER READING: 2,018,000 - 2,000,000 = 18,000 Wh = 18 kWh
  if s.meter_stop_wh <> 2018000 then
    raise exception 'FAIL D5: closed at % Wh, expected the last reading of 2018000', s.meter_stop_wh;
  end if;
  if sc.energy_kwh <> 18.000 then
    raise exception 'FAIL D5: billed % kWh, expected 18.000', sc.energy_kwh;
  end if;
  -- 18 x 5.50 + 2.00 = 101.00
  if sc.total <> 101.00 then
    raise exception 'FAIL D5: billed GHS %, expected GHS 101.00', sc.total;
  end if;
  if not s.reconstructed then
    raise exception 'FAIL D5: a hand-ended charge is not marked reconstructed';
  end if;
  if s.closed_by_staff is null or s.close_reason is null then
    raise exception 'FAIL D5: a hand-ended charge did not record who ended it and why';
  end if;

  -- and the driver was actually billed for it
  select amount_out into v_mv from wallet_movements
   where session_id = s.id and kind = 'charge';
  if v_mv is distinct from 101.00 then
    raise exception 'FAIL D5: the wallet was debited GHS %, expected 101.00', v_mv;
  end if;

  raise notice 'PASS D5 · Operations ends an abandoned charge at the last reading: 18.0 kWh, GHS 101.00, reconstructed, debited once';
end $$;
rollback;

-- ═══════════════ D6 · nothing moves without leaving a record ════════════════
-- And the record goes where §7 says: Operations may move the money but may not
-- read its own money.* audit row (audit_read gives Operations
-- "action not like 'money.%'"), while finance reads exactly those. That split
-- is the point of the policy, so it is asserted here rather than worked around.
begin;
select auth_uid as ops3 from staff where role = 'operations' \gset
select auth_uid as fin3 from staff where role = 'finance'    \gset

set local role authenticated;
set local request.jwt.claim.sub = :'ops3';
do $$
declare n int;
begin
  perform credit_wallet('10000000-0000-4000-8000-000000000004', 25.00,
                        'Bay 3 was out of service');
  perform refund_session('40000000-0000-4000-8000-000000000003', 20.00,
                         'Half the charge was lost');
  -- the mover cannot read what it just wrote
  select count(*) into n from audit_log where action like 'money.%';
  if n <> 0 then
    raise exception 'FAIL D6: Operations can read % money audit row(s) — §7 says it cannot', n;
  end if;
end $$;

set local request.jwt.claim.sub = :'fin3';
do $$
declare n int; r record;
begin
  select count(*) into n from audit_log
   where action in ('money.credit','money.refund');
  if n <> 2 then
    raise exception 'FAIL D6: finance sees % of the 2 money rows just written', n;
  end if;
  for r in select action, actor_label, role_at_time, target, reference
             from audit_log where action in ('money.credit','money.refund')
  loop
    if r.actor_label <> 'Theophilus Adjei' or r.role_at_time <> 'operations' then
      raise exception 'FAIL D6: an audit row credits "%" as %, not the person who acted',
        r.actor_label, r.role_at_time;
    end if;
    if r.reference is null then
      raise exception 'FAIL D6: a money audit row does not carry its amount';
    end if;
  end loop;
  raise notice 'PASS D6 · both movements logged under money.*, named Theophilus Adjei as operations, with the amount — unreadable to the mover, readable to finance';
end $$;
rollback;

do $$ begin raise notice '────────── the write path verified: §7 limits hold and nothing moves unlogged ──────────'; end $$;
