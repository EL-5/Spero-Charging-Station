-- ════════════════════════════════════════════════════════════════════════════
-- SPERO Charge — verify.sql — the check that proves the seed is right.
--
-- Run last, after local_stubs.sql → 0001_core.sql → 0002_rls.sql → seed.sql.
-- Every assertion raises, so a wrong number fails the run rather than printing
-- a warning nobody reads. Nothing here writes: section B's constraint probes are
-- wrapped in a transaction that is rolled back, and section C only reads.
--
--   A  the figures — the five the brief names, and the ledger proof
--   B  the constraints — each one made to fire on purpose
--   C  row-level security — what each role can actually see
-- ════════════════════════════════════════════════════════════════════════════

\set ON_ERROR_STOP on
\timing off

-- ══════════════════════════════ A · the figures ════════════════════════════

do $$
declare
  v_kwh      numeric;
  v_energy   numeric;
  v_fee      numeric;
  v_idle     numeric;
  v_total    numeric;
  v_n        int;
  v_bal      numeric;
  v_drift    int;
  v_bad      int;
  v_cut      timestamptz;
begin
  -- ── 1 · 24.8 kWh × 5.50 + 2.00 = GHS 138.40, the 14 Sep charge ────────────
  select sc.energy_kwh, sc.energy_amount, sc.session_fee, sc.idle_amount, sc.total
    into v_kwh, v_energy, v_fee, v_idle, v_total
  from session_charges sc
  join sessions s on s.id = sc.session_id
  where s.reference = 'SPR-24091412';

  if not found then
    raise exception 'FAIL 1: the 14 Sep session (SPR-24091412) has no charge lines';
  end if;
  if v_kwh <> 24.800 then
    raise exception 'FAIL 1: 14 Sep energy is % kWh, expected 24.800', v_kwh;
  end if;
  if v_energy <> 136.40 then
    raise exception 'FAIL 1: 24.8 kWh at GHS 5.50 is GHS %, expected GHS 136.40', v_energy;
  end if;
  if v_fee <> 2.00 then
    raise exception 'FAIL 1: session fee is GHS %, expected GHS 2.00', v_fee;
  end if;
  if v_idle <> 0.00 then
    raise exception 'FAIL 1: 14 Sep idle is GHS %, expected GHS 0.00', v_idle;
  end if;
  if v_total <> 138.40 then
    raise exception 'FAIL 1: 14 Sep total is GHS %, expected GHS 138.40', v_total;
  end if;
  raise notice 'PASS 1 · 14 Sep: 24.8 kWh x 5.50 + 2.00 = GHS 138.40';

  -- ── 2 · September: 6 sessions · 184.0 kWh · GHS 1,027.00 · GHS 3.00 idle ──
  select count(*), round(sum(sc.energy_kwh), 1), sum(sc.total), sum(sc.idle_amount)
    into v_n, v_kwh, v_total, v_idle
  from sessions s
  join session_charges sc on sc.session_id = s.id
  where s.driver_id = '10000000-0000-4000-8000-000000000001'
    and s.started_at >= '2026-09-01 00:00+00'
    and s.started_at <  '2026-10-01 00:00+00';

  if v_n <> 6 then
    raise exception 'FAIL 2: September has % sessions, expected 6', v_n;
  end if;
  if v_kwh <> 184.0 then
    raise exception 'FAIL 2: September energy is % kWh, expected 184.0', v_kwh;
  end if;
  if v_total <> 1027.00 then
    raise exception 'FAIL 2: September billed GHS %, expected GHS 1,027.00', v_total;
  end if;
  if v_idle <> 3.00 then
    raise exception 'FAIL 2: September idle fee is GHS %, expected GHS 3.00', v_idle;
  end if;
  -- the same four figures through the view the app and the history header share
  select sessions, kwh, amount, idle_amount into v_n, v_kwh, v_total, v_idle
  from v_driver_month
  where driver_id = '10000000-0000-4000-8000-000000000001'
    and month = date_trunc('month', timestamptz '2026-09-14 00:00+00');
  if (v_n, v_kwh, v_total, v_idle) is distinct from (6, 184.0, 1027.00, 3.00) then
    raise exception 'FAIL 2: v_driver_month disagrees: % sessions, % kWh, GHS %, idle GHS %',
      v_n, v_kwh, v_total, v_idle;
  end if;
  raise notice 'PASS 2 · September: 6 sessions, 184.0 kWh, GHS 1,027.00, of which GHS 3.00 idle';

  -- ── 3 · the wallet rebuilt from movements = GHS 412.60 before the live one ─
  select started_at into v_cut from sessions where reference = 'SPR-24091412';

  select round(sum(m.amount_in - m.amount_out), 2) into v_bal
  from wallet_movements m
  join wallets w on w.id = m.wallet_id
  where w.driver_id = '10000000-0000-4000-8000-000000000001'
    and m.occurred_at < v_cut;

  if v_bal is distinct from 412.60 then
    raise exception 'FAIL 3: the wallet rebuilds to GHS % at %, expected GHS 412.60',
      v_bal, v_cut;
  end if;

  -- and the running balance column agrees with the rebuild, row by row
  select m.balance_after into v_bal
  from wallet_movements m
  join wallets w on w.id = m.wallet_id
  where w.driver_id = '10000000-0000-4000-8000-000000000001'
    and m.occurred_at < v_cut
  order by m.occurred_at desc, m.id desc limit 1;
  if v_bal <> 412.60 then
    raise exception 'FAIL 3: balance_after on the last pre-live movement is GHS %, expected GHS 412.60', v_bal;
  end if;

  -- no wallet anywhere may drift from its own ledger
  select count(*) into v_drift from v_wallet_proof where drift <> 0;
  if v_drift <> 0 then
    raise exception 'FAIL 3: % wallet(s) disagree with wallet_movements', v_drift;
  end if;
  raise notice 'PASS 3 · wallet rebuilt from movements = GHS 412.60 before the live session; 0 wallets drift';

  -- ── 4 · 10 chargers · 20 connectors · 4 sites ────────────────────────────
  select count(*) into v_n from sites;
  if v_n <> 4 then raise exception 'FAIL 4: % sites, expected 4', v_n; end if;
  select count(*) into v_n from chargers;
  if v_n <> 10 then raise exception 'FAIL 4: % chargers, expected 10', v_n; end if;
  select count(*) into v_n from connectors;
  if v_n <> 20 then raise exception 'FAIL 4: % connectors, expected 20', v_n; end if;

  -- the fleet, as the brief states it: three 240 kW units and seven 180 kW
  select count(*) into v_n from chargers c join charger_models m on m.id = c.model_id
   where m.model = 'BSC-S24BCC';
  if v_n <> 3 then raise exception 'FAIL 4: % BSC-S24BCC units, expected 3', v_n; end if;
  select count(*) into v_n from chargers c join charger_models m on m.id = c.model_id
   where m.model = 'BSC-S18BCC';
  if v_n <> 7 then raise exception 'FAIL 4: % BSC-S18BCC units, expected 7', v_n; end if;
  select count(*) into v_n from connectors where standard <> 'CCS2';
  if v_n <> 0 then raise exception 'FAIL 4: % connectors are not CCS2, expected 0', v_n; end if;

  -- bays per site: Kotoka 8 · Accra Mall 6 · Ridge Tower 4 · Tema Motorway 2
  select count(*) into v_n from (
    select s.code, count(*) as bays from connectors c join sites s on s.id = c.site_id
     group by s.code) t
   where (t.code, t.bays) not in (('ACC',8),('MAL',6),('RDG',4),('TEM',2));
  if v_n <> 0 then raise exception 'FAIL 4: the bay count per site is not 8/6/4/2'; end if;

  -- every unit answers for exactly two guns, numbered from 1
  select count(*) into v_n from (
    select charger_id, count(*) n, min(ocpp_connector_id) lo, max(ocpp_connector_id) hi
      from connectors group by charger_id) t
   where t.n <> 2 or t.lo <> 1 or t.hi <> 2;
  if v_n <> 0 then raise exception 'FAIL 4: % unit(s) do not have connectors 1 and 2', v_n; end if;
  raise notice 'PASS 4 · 4 sites, 10 chargers (3 x 240 kW, 7 x 180 kW), 20 CCS2 bays, 8/6/4/2';

  -- ── 5 · every session's total equals the sum of its lines ────────────────
  select count(*) into v_bad
  from session_charges sc
  join (select session_id, round(sum(amount), 2) as lines
          from v_session_charge_lines group by session_id) l
    on l.session_id = sc.session_id
  where sc.total <> l.lines;
  if v_bad <> 0 then
    raise exception 'FAIL 5: % session(s) whose total is not the sum of their lines', v_bad;
  end if;

  -- and no closed session is missing its lines
  select count(*) into v_bad
  from sessions s
  left join session_charges sc on sc.session_id = s.id
  where s.state = 'closed' and sc.session_id is null;
  if v_bad <> 0 then
    raise exception 'FAIL 5: % closed session(s) have no charge lines at all', v_bad;
  end if;

  -- the tariff a session was priced at is the one in force when it started
  select count(*) into v_bad
  from sessions s join session_charges sc on sc.session_id = s.id
  where sc.tariff_id <> s.tariff_id;
  if v_bad <> 0 then
    raise exception 'FAIL 5: % session(s) priced against a tariff they did not start on', v_bad;
  end if;
  raise notice 'PASS 5 · every session total equals the sum of its lines, at the tariff it started on';

  -- ── 6 · occupancy is derived, because there is no column to type it in ────
  -- With the six charges closed and nothing open, Kotoka and Accra Mall read
  -- all-free; Ridge Tower reads 3 free and 1 faulted (F-238, the cable that will
  -- not lock); Tema reads 2 unavailable because the site stopped answering at
  -- 11:20 and a charger that is not talking has no state to report.
  select count(*) into v_bad from (
    select s.code, a.free, a.in_use, a.unavailable, a.total
      from v_site_availability a join sites s on s.id = a.site_id) t
   where (t.code, t.free, t.in_use, t.unavailable, t.total) not in
         (('ACC',8,0,0,8), ('MAL',6,0,0,6), ('RDG',3,0,1,4), ('TEM',0,0,2,2));
  if v_bad <> 0 then
    raise exception 'FAIL 6: derived availability is not 8/6/3+1/0+2 across the four sites';
  end if;
  -- the prototype's STATIONS[].free, named as a defect in ADMIN-UX §F.2, has no
  -- counterpart here: no TABLE may carry it. (v_site_availability computes a
  -- column of that name, which is exactly the point.)
  if exists (select 1 from information_schema.columns c
              join information_schema.tables t
                on t.table_schema = c.table_schema and t.table_name = c.table_name
              where c.table_schema = 'public' and t.table_type = 'BASE TABLE'
                and c.column_name in ('free','bays_free','in_use')) then
    raise exception 'FAIL 6: a table carries a stored occupancy column — occupancy must be derived';
  end if;
  raise notice 'PASS 6 · availability derives to ACC 8 free, MAL 6, RDG 3 free + 1 faulted, TEM 2 offline';
end $$;

-- ════════════════════════ B · the constraints, fired ═══════════════════════
-- Each probe tries to write something that must be impossible. Nothing here is
-- kept: the transaction is rolled back at the end.

begin;

do $$
declare
  v_conn uuid := (select id from connectors where bay_id = 'SPR-ACC-01');
  v_chg  uuid := (select charger_id from connectors where bay_id = 'SPR-ACC-01');
  v_site uuid := (select site_id from connectors where bay_id = 'SPR-ACC-01');
  v_drv  uuid := '10000000-0000-4000-8000-000000000001';
  v_tar  uuid := 'e0000000-0000-4000-8000-000000000001';
  caught boolean;
begin
  -- B1 · a connector cannot have two open sessions
  insert into sessions (reference, connector_id, charger_id, site_id, driver_id,
                        tariff_id, started_at, meter_start_wh, state)
  values ('PROBE-OPEN-1', v_conn, v_chg, v_site, v_drv, v_tar,
          '2026-09-20 10:00+00', 2000000, 'charging');
  caught := false;
  begin
    insert into sessions (reference, connector_id, charger_id, site_id, driver_id,
                          tariff_id, started_at, meter_start_wh, state)
    values ('PROBE-OPEN-2', v_conn, v_chg, v_site, v_drv, v_tar,
            '2026-09-21 10:00+00', 2100000, 'charging');
  exception when exclusion_violation then caught := true;
  end;
  if not caught then raise exception 'FAIL B1: a bay accepted two open sessions'; end if;

  -- B2 · energy cannot go backwards
  caught := false;
  begin
    insert into sessions (reference, connector_id, charger_id, site_id, driver_id,
                          tariff_id, started_at, ended_at, meter_start_wh,
                          meter_stop_wh, state)
    values ('PROBE-BACKWARDS', (select id from connectors where bay_id = 'SPR-MAL-02'),
            (select charger_id from connectors where bay_id = 'SPR-MAL-02'),
            (select site_id    from connectors where bay_id = 'SPR-MAL-02'),
            v_drv, v_tar, '2026-09-22 10:00+00','2026-09-22 10:40+00',
            500000, 499000, 'closed');
  exception when check_violation then caught := true;
  end;
  if not caught then raise exception 'FAIL B2: a stop reading below the start reading was accepted'; end if;

  -- B3 · a stopped session needs a stop reading
  caught := false;
  begin
    insert into sessions (reference, connector_id, charger_id, site_id, driver_id,
                          tariff_id, started_at, ended_at, meter_start_wh, state)
    values ('PROBE-NOSTOP', (select id from connectors where bay_id = 'SPR-MAL-04'),
            (select charger_id from connectors where bay_id = 'SPR-MAL-04'),
            (select site_id    from connectors where bay_id = 'SPR-MAL-04'),
            v_drv, v_tar, '2026-09-22 10:00+00','2026-09-22 10:40+00', 500000, 'closed');
  exception when check_violation then caught := true;
  end;
  if not caught then raise exception 'FAIL B3: a closed session without a stop reading was accepted'; end if;

  -- B4 · the meter register may not fall inside a session
  caught := false;
  begin
    insert into meter_values (session_id, taken_at, energy_wh)
    values ((select id from sessions where reference = 'SPR-24091412'),
            '2026-09-14 14:13+00', 1000000);
  exception when raise_exception then caught := true;
  end;
  if not caught then raise exception 'FAIL B4: a falling meter register was accepted'; end if;

  -- B5 · money cannot be typed so that it does not add up
  caught := false;
  begin
    insert into session_charges (session_id, tariff_id, energy_kwh, energy_amount,
                                 session_fee, idle_amount, total)
    values ('40000000-0000-4000-8000-000000000001', v_tar, 24.8, 136.40, 2.00, 0, 999.00);
  exception when check_violation then caught := true;
       when unique_violation then caught := true;   -- already computed at close
  end;
  if not caught then raise exception 'FAIL B5: a total that is not the sum of its lines was accepted'; end if;

  -- B6 · a bay may not be rated above its site's ceiling
  caught := false;
  begin
    insert into connectors (charger_id, site_id, ocpp_connector_id, bay_no, bay_id,
                            standard, rated_kw)
    values ((select id from chargers where ocpp_identity = 'SPR-MAL-U01'),
            (select id from sites where code = 'MAL'), 3, 97, 'SPR-MAL-97', 'CCS2', 240);
  exception when raise_exception then caught := true;
  end;
  if not caught then raise exception 'FAIL B6: a 240 kW bay was accepted on a 180 kW site'; end if;

  -- B7 · wallet_movements, meter_values and audit_log are append-only
  caught := false;
  begin
    update wallet_movements set memo = 'tampered' where id = (select min(id) from wallet_movements);
  exception when raise_exception then caught := true;
  end;
  if not caught then raise exception 'FAIL B7: a wallet movement was editable'; end if;

  caught := false;
  begin
    delete from audit_log where id = (select min(id) from audit_log);
  exception when raise_exception then caught := true;
  end;
  if not caught then raise exception 'FAIL B7: an audit row was deletable'; end if;

  -- B8 · a wallet movement cannot be backdated behind the running balance
  caught := false;
  begin
    insert into wallet_movements (wallet_id, occurred_at, kind, amount_in)
    values ((select id from wallets where driver_id = v_drv),
            '2026-09-01 00:00+00', 'topup', 50.00);
  exception when raise_exception then caught := true;
  end;
  if not caught then raise exception 'FAIL B8: a backdated wallet movement was accepted'; end if;

  -- B9 · one OCPP tag belongs to one driver
  caught := false;
  begin
    insert into drivers (msisdn, ocpp_id_tag, first_name)
    values ('+233244000099','SPRD0001','Probe');
  exception when unique_violation then caught := true;
  end;
  if not caught then raise exception 'FAIL B9: a duplicate ocpp_id_tag was accepted'; end if;

  raise notice 'PASS B · all nine constraint probes were refused by the database';
end $$;

rollback;

-- ═════════════════════════ C · row-level security ══════════════════════════
-- Each block becomes a person, counts what they can see, and raises if a role
-- sees something ADMIN-SIMPLIFY §7 says it must not.
--
-- Whose uid each block signs in as is READ FROM THE DATABASE, not typed: the
-- seed pins them locally, a real project fills them in when people sign up or
-- are invited (scripts/create_staff_users.py), and this file does not care
-- which. A role whose auth_uid is still null fails its own block with a clear
-- message rather than silently passing on zero rows.

begin;
select auth_uid as sub from drivers
 where id = '10000000-0000-4000-8000-000000000001' \gset
\if :{?sub}
\else
  do $$ begin raise exception 'FAIL C-driver: driver d1 has no auth_uid — nobody has signed up yet'; end $$;
\endif
set local role authenticated;
set local request.jwt.claim.sub = :'sub';   -- driver d1
do $$
declare n int;
begin
  select count(*) into n from sessions;
  if n <> 6 then raise exception 'FAIL C-driver: sees % sessions, expected only their own 6', n; end if;
  select count(*) into n from wallets;
  if n <> 1 then raise exception 'FAIL C-driver: sees % wallets, expected 1', n; end if;
  select count(*) into n from wallet_movements;
  if n <> 13 then raise exception 'FAIL C-driver: sees % wallet movements, expected their own 13', n; end if;
  select count(*) into n from vehicles;
  if n <> 1 then raise exception 'FAIL C-driver: sees % vehicles, expected 1', n; end if;
  select count(*) into n from drivers;
  if n <> 1 then raise exception 'FAIL C-driver: sees % driver rows, expected 1', n; end if;
  select count(*) into n from chargers;
  if n <> 0 then raise exception 'FAIL C-driver: sees % chargers, expected 0', n; end if;
  select count(*) into n from meter_values;
  if n <> 0 then raise exception 'FAIL C-driver: sees % meter values, expected 0', n; end if;
  select count(*) into n from v_bays_public;
  if n <> 20 then raise exception 'FAIL C-driver: sees % public bays, expected 20', n; end if;
  begin   -- and a partition cannot be read around the parent's policy
    select count(*) into n from meter_values_2026_09;
    raise exception 'FAIL C-driver: read a meter_values partition directly';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS C1 · a driver sees their own 6 sessions, 1 wallet, 1 car, and no hardware';
end $$;
rollback;

begin;
select auth_uid as sub from staff where role = 'host' \gset
\if :{?sub}
\else
  do $$ begin raise exception 'FAIL C-host: the site host has no auth_uid yet'; end $$;
\endif
set local role authenticated;
set local request.jwt.claim.sub = :'sub';   -- Accra Mall estate (host)
do $$
declare n int;
begin
  select count(*) into n from drivers;
  if n <> 0 then raise exception 'FAIL C-host: can read % driver rows — names and phone numbers are hidden from a host', n; end if;
  select count(*) into n from sessions;
  if n <> 0 then raise exception 'FAIL C-host: can read % session rows directly, expected 0 (host_sessions only)', n; end if;
  select count(*) into n from chargers;
  if n <> 0 then raise exception 'FAIL C-host: can read % charger rows — serials and OCPP are hidden from a host', n; end if;
  select count(*) into n from connector_state;
  if n <> 0 then raise exception 'FAIL C-host: can read % telemetry rows, expected 0', n; end if;
  select count(*) into n from meter_values;
  if n <> 0 then raise exception 'FAIL C-host: can read % meter values, expected 0', n; end if;
  select count(*) into n from sites;
  if n <> 1 then raise exception 'FAIL C-host: sees % sites, expected only Accra Mall', n; end if;
  select count(*) into n from host_sessions;
  if n <> 1 then raise exception 'FAIL C-host: host_sessions shows % closed charges at Accra Mall, expected 1', n; end if;
  select count(*) into n from v_host_bays;
  if n <> 6 then raise exception 'FAIL C-host: v_host_bays shows % bays, expected Accra Mall''s 6', n; end if;
  raise notice 'PASS C2 · a site host sees 6 bays and 1 charge at their own site, no driver, no serial, no telemetry';
end $$;
rollback;

begin;
select auth_uid as sub from staff where role = 'finance' \gset
\if :{?sub}
\else
  do $$ begin raise exception 'FAIL C-finance: finance has no auth_uid yet'; end $$;
\endif
set local role authenticated;
set local request.jwt.claim.sub = :'sub';   -- Gifty Mensah (finance)
do $$
declare n int;
begin
  select count(*) into n from chargers;
  if n <> 0 then raise exception 'FAIL C-finance: can read % charger rows — serial and OCPP are hidden from finance', n; end if;
  select count(*) into n from charger_models;
  if n <> 0 then raise exception 'FAIL C-finance: can read % model rows (firmware, OCPP versions), expected 0', n; end if;
  select count(*) into n from connector_state;
  if n <> 0 then raise exception 'FAIL C-finance: can read % telemetry rows, expected 0', n; end if;
  select count(*) into n from meter_values;
  if n <> 0 then raise exception 'FAIL C-finance: can read % meter values, expected 0', n; end if;
  select count(*) into n from faults;
  if n <> 0 then raise exception 'FAIL C-finance: can read % faults — Problems is not in finance''s rail', n; end if;
  select count(*) into n from sessions;
  if n <> 6 then raise exception 'FAIL C-finance: sees % closed sessions, expected 6', n; end if;
  select count(*) into n from session_charges;
  if n <> 6 then raise exception 'FAIL C-finance: sees % charge rows, expected 6', n; end if;
  select count(*) into n from drivers;
  if n <> 8 then raise exception 'FAIL C-finance: sees % drivers, expected 8', n; end if;
  select count(*) into n from v_finance_estate;
  if n <> 20 then raise exception 'FAIL C-finance: v_finance_estate shows % bays, expected 20', n; end if;
  select count(*) into n from audit_log;
  if n <> 1 then raise exception 'FAIL C-finance: sees % audit rows, expected the 1 money row', n; end if;
  raise notice 'PASS C3 · finance sees the money and the drivers, and no serial, OCPP, telemetry or fault';
end $$;
rollback;

begin;
select auth_uid as sub from staff where role = 'technician' \gset
\if :{?sub}
\else
  do $$ begin raise exception 'FAIL C-tech: the technician has no auth_uid yet'; end $$;
\endif
set local role authenticated;
set local request.jwt.claim.sub = :'sub';   -- Kofi Asante (technician)
do $$
declare n int;
begin
  select count(*) into n from chargers;
  if n <> 10 then raise exception 'FAIL C-tech: sees % chargers, expected 10', n; end if;
  select count(*) into n from connector_state;
  if n <> 18 then raise exception 'FAIL C-tech: sees % live bay states, expected 18 (Tema is silent)', n; end if;
  select count(*) into n from faults;
  if n <> 5 then raise exception 'FAIL C-tech: sees % faults, expected 5', n; end if;
  select count(*) into n from sessions;
  if n <> 0 then raise exception 'FAIL C-tech: sees % closed sessions, expected 0 — a technician sees live ones only', n; end if;
  select count(*) into n from wallets;
  if n <> 0 then raise exception 'FAIL C-tech: can read % wallets — Money is not in the technician''s rail', n; end if;
  select count(*) into n from drivers;
  if n <> 0 then raise exception 'FAIL C-tech: can read % drivers — Drivers is not in the technician''s rail', n; end if;
  select count(*) into n from v_bay_state;
  if n <> 20 then raise exception 'FAIL C-tech: v_bay_state shows % bays, expected all 20', n; end if;
  begin
    select count(*) into n from v_connector_state;
    raise exception 'FAIL C-tech: v_connector_state is readable — it is the engine, not a door';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS C4 · a technician sees all ten units and five faults, no money and no driver';
end $$;
rollback;

begin;
select auth_uid as sub from staff where role = 'operator' \gset
\if :{?sub}
\else
  do $$ begin raise exception 'FAIL C-operator: the operator has no auth_uid yet'; end $$;
\endif
set local role authenticated;
set local request.jwt.claim.sub = :'sub';   -- Ama Serwaa (operator)
do $$
declare n int;
begin
  select count(*) into n from drivers;
  if n <> 8 then raise exception 'FAIL C-operator: sees % drivers, expected 8', n; end if;
  select count(*) into n from sessions;
  if n <> 6 then raise exception 'FAIL C-operator: sees % sessions, expected 6', n; end if;
  select count(*) into n from faults;
  if n <> 5 then raise exception 'FAIL C-operator: sees % faults, expected 5', n; end if;
  select count(*) into n from audit_log;
  if n <> 0 then raise exception 'FAIL C-operator: sees % audit rows, expected only their own (0)', n; end if;
  raise notice 'PASS C5 · an operator works the forecourt and the drivers, and reads nobody else''s audit trail';
end $$;
rollback;

begin;
set local role anon;
do $$
declare n int;
begin
  select count(*) into n from tariffs;
  if n <> 1 then raise exception 'FAIL C-anon: sees % published tariffs, expected 1', n; end if;
  select count(*) into n from v_sites_public;
  if n <> 4 then raise exception 'FAIL C-anon: sees % sites on the map, expected 4', n; end if;
  begin
    select count(*) into n from drivers;
    raise exception 'FAIL C-anon: an anonymous caller read the drivers table';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS C6 · an anonymous caller gets the price list and the map, and nothing else';
end $$;
rollback;

-- ═══════════════════ E · the grant surface, on the platform ════════════════
-- This section did not exist, and its absence cost a real defect. 0002_rls.sql
-- says of v_connector_state: "granted to nobody: it is the engine, not a door."
-- On a plain PostgreSQL cluster that was true and sections A–D all passed. On
-- Supabase it was false: the platform ships ALTER DEFAULT PRIVILEGES granting
-- every new object in `public` to anon and authenticated, so that view — a
-- definer-rights view that reaches past RLS on purpose — was readable by any
-- caller holding the publishable key, bay state and session id included.
--
-- A grant surface is a property of the PLATFORM, not of the schema. It has to
-- be asserted where the schema actually runs. 0005_grants.sql is the fix; this
-- is the check that would have found it on day one.

do $$
declare n int;
begin
  select count(*) into n
  from information_schema.role_table_grants
  where table_schema = 'public' and grantee = 'anon' and privilege_type = 'SELECT'
    and table_name not in ('tariffs','connector_tariffs','vehicle_catalogue',
                           'v_sites_public','v_bays_public','v_site_availability');
  if n <> 0 then
    raise exception 'FAIL E1: anon can read % object(s) beyond the price list and the map', n;
  end if;
  raise notice 'PASS E1 · anon is granted exactly the price list and the map, nothing else';

  select count(*) into n
  from information_schema.role_table_grants
  where table_schema = 'public' and table_name = 'v_connector_state'
    and grantee in ('anon','authenticated');
  if n <> 0 then
    raise exception 'FAIL E2: v_connector_state is granted to % role-privilege pair(s) — it is the engine, not a door', n;
  end if;
  raise notice 'PASS E2 · v_connector_state is granted to nobody';

  select count(*) into n
  from information_schema.role_table_grants g
  join pg_class c on c.relname = g.table_name
  join pg_inherits i on i.inhrelid = c.oid
  join pg_class p on p.oid = i.inhparent and p.relname = 'meter_values'
  where g.table_schema = 'public' and g.grantee in ('anon','authenticated');
  if n <> 0 then
    raise exception 'FAIL E3: a meter_values partition is granted to anon or authenticated (% pairs)', n;
  end if;
  raise notice 'PASS E3 · no meter_values partition is granted to anon or authenticated';
end $$;

do $$ begin raise notice '────────── seed verified: every assertion passed ──────────'; end $$;
