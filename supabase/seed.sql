-- ════════════════════════════════════════════════════════════════════════════
-- SPERO Charge — seed.sql
--
-- The real estate, the real people and the six September charges. Every figure
-- here is lifted from the prototype models, which are the specification:
--   parts/c-data.html — TARIFF 5.50 · FEE 2.00 · IDLE 0.50 · GRACE 10 ·
--                       STATIONS · SESSIONS · VEHICLES · BAL 412.60 · WHO
--   parts/c-adm.html  — UNITS (ten BESCORE units) · MODELS · SITE_META · TEAM ·
--                       DRIVERS · FAULTS · AUDIT
--
-- Ids are fixed, never gen_random_uuid(), so tests can reference them:
--   a0… sites   b0… charger models   c0… chargers   d0… connectors (bays)
--   e0… tariffs f0… staff            10… drivers    20…/21… vehicles
--   30… wallets 40… sessions         50… faults
--   90… staff auth uids              91… driver auth uids
--
-- NO MONEY IS TYPED for a charge. session_charges rows are produced by the
-- close trigger from measured energy and the tariff in force at start, and the
-- wallet debits are read back from those rows. The only typed money is the
-- tariff itself, the GHS 200 top-ups and the opening balances — all of which
-- are facts, not arithmetic.
--
-- Dates: Ghana runs on UTC+0, so every timestamp is +00. The prototype prints
-- bare day-months ("14 Sep"); BUILD-PLAN §2.5 dates the Standard tariff
-- 18 Aug 2026, so 2026 is the year throughout. Session references keep the
-- prototype's literal "24" prefix (sRef() hard-codes it) because they are
-- printed on receipts and must not be silently renumbered.
-- ════════════════════════════════════════════════════════════════════════════

begin;

-- ─────────────────────────────── 1 · sites ──────────────────────────────────
-- STATIONS (c-data) joined with SITE_META (c-adm). power_ceiling_kw is the
-- station's published kw; no bay may be rated above it.
insert into sites (id, code, name, area, open_24h, opens, closes,
                   power_ceiling_kw, power_source, host_name, host_share,
                   live_since, state) values
  ('a0000000-0000-4000-8000-000000000001','ACC','Kotoka Airport Hub','Airport City · Accra',
   true,  null,    null,    240, 'grid', null,           0,      '2026-08-18','active'),
  ('a0000000-0000-4000-8000-000000000002','MAL','Accra Mall','Tetteh Quarshie',
   false,'06:00', '22:00', 180, 'grid', 'Accra Mall',    0.1200, '2026-08-26','active'),
  ('a0000000-0000-4000-8000-000000000003','RDG','Ridge Tower','6th Avenue · Ridge',
   false,'06:00', '22:00', 180, 'grid', 'Ridge Tower',   0.1000, '2026-09-02','active'),
  ('a0000000-0000-4000-8000-000000000004','TEM','Tema Motorway','Motorway roundabout',
   true,  null,    null,    240, 'grid', null,           0,      '2026-09-09','active');

-- ──────────────────────────── 2 · charger models ────────────────────────────
-- BESCORE "Super EV charger (EU)" datasheet figures, verbatim: two fixed CCS2
-- cables, 250 A continuous (400 A boost), 150–1000 V, one shared power pool,
-- minimum firmware V1.0.6, OCPP 1.6J on day one. mTLS is evidenced for the
-- family (OCA cert F01.OCA.0016.1183.CS) but the certificate names BSC-S12BCC
-- only, so proven_on_201 stays false for both.
insert into charger_models (id, vendor, model, current_type, max_kw, sockets, standards,
                            amps_continuous, amps_boost, volts_min, volts_max, shares_pool,
                            min_firmware, ocpp_versions, supports_mtls, setup_method,
                            proven_on_201) values
  ('b0000000-0000-4000-8000-000000000001','BESCORE','BSC-S18BCC','dc',180,2,
   '{CCS2,CCS2}', 250, 400, 150, 1000, true, 'V1.0.6', '{1.6J}', true, 'screen', false),
  ('b0000000-0000-4000-8000-000000000002','BESCORE','BSC-S24BCC','dc',240,2,
   '{CCS2,CCS2}', 250, 400, 150, 1000, true, 'V1.0.6', '{1.6J}', true, 'screen', false);

-- ─────────────────────────────── 3 · staff ──────────────────────────────────
-- TEAM, with the six roles. The Accra Mall estate is a host scoped to one site;
-- everyone else is all_sites, as TEAM declares.
insert into staff (id, auth_uid, msisdn, name, role, all_sites, state, last_seen_at) values
  ('f0000000-0000-4000-8000-000000000001','90000000-0000-4000-8000-000000000001',
   '+233245128842','Theophilus Adjei','operations',true, 'active','2026-09-14 08:41+00'),
  ('f0000000-0000-4000-8000-000000000002','90000000-0000-4000-8000-000000000002',
   '+233207714408','Kofi Asante',     'technician',true, 'active','2026-09-14 13:41+00'),
  ('f0000000-0000-4000-8000-000000000003','90000000-0000-4000-8000-000000000003',
   '+233559023318','Ama Serwaa',      'operator',  true, 'active','2026-09-14 09:12+00'),
  ('f0000000-0000-4000-8000-000000000004','90000000-0000-4000-8000-000000000004',
   '+233243308807','Gifty Mensah',    'finance',   true, 'active','2026-09-14 09:20+00'),
  ('f0000000-0000-4000-8000-000000000005','90000000-0000-4000-8000-000000000005',
   '+233302741100','Accra Mall estate','host',     false,'active','2026-09-11 16:02+00'),
  ('f0000000-0000-4000-8000-000000000006','90000000-0000-4000-8000-000000000006',
   '+233240000001','Spero director',  'owner',     true, 'active','2026-09-13 18:30+00');

insert into staff_sites (staff_id, site_id)
select 'f0000000-0000-4000-8000-000000000005'::uuid, id from sites where code = 'MAL';

-- ────────────────────────────── 4 · chargers ────────────────────────────────
-- The ten units of UNITS, with their serials and firmware exactly as the
-- console holds them. SPR-ACC-U05 (the eleventh, a spare in the commissioning
-- queue) is deliberately NOT seeded: the fleet is ten units and twenty bays.
insert into chargers (id, ocpp_identity, site_id, model_id, serial_plate,
                      serial_reported, firmware_reported, ocpp_version,
                      security_profile, state, commissioning_step, created_by)
select x.id::uuid, x.identity, s.id, m.id, x.sn, x.sn, x.fw, '1.6J', 2, 'live', 8,
       'f0000000-0000-4000-8000-000000000002'::uuid    -- built by Kofi Asante
from (values
  ('c0000000-0000-4000-8000-000000000001','SPR-ACC-U01','ACC','BSC-S24BCC','BSC24-2609-00123','V1.0.6'),
  ('c0000000-0000-4000-8000-000000000002','SPR-ACC-U02','ACC','BSC-S24BCC','BSC24-2609-00124','V1.0.6'),
  ('c0000000-0000-4000-8000-000000000003','SPR-ACC-U03','ACC','BSC-S18BCC','BSC18-2609-00131','V1.0.6'),
  ('c0000000-0000-4000-8000-000000000004','SPR-ACC-U04','ACC','BSC-S18BCC','BSC18-2609-00132','V1.0.6'),
  ('c0000000-0000-4000-8000-000000000005','SPR-MAL-U01','MAL','BSC-S18BCC','BSC18-2609-00204','V1.0.6'),
  ('c0000000-0000-4000-8000-000000000006','SPR-MAL-U02','MAL','BSC-S18BCC','BSC18-2609-00205','V1.0.6'),
  ('c0000000-0000-4000-8000-000000000007','SPR-MAL-U03','MAL','BSC-S18BCC','BSC18-2609-00206','V1.0.6'),
  ('c0000000-0000-4000-8000-000000000008','SPR-RDG-U01','RDG','BSC-S18BCC','BSC18-2609-00277','V1.0.6'),
  ('c0000000-0000-4000-8000-000000000009','SPR-RDG-U02','RDG','BSC-S18BCC','BSC18-2609-00278','V1.0.4'),
  ('c0000000-0000-4000-8000-000000000010','SPR-TEM-U01','TEM','BSC-S24BCC','BSC24-2609-00311','V1.0.4')
) as x(id, identity, code, model, sn, fw)
join sites s          on s.code  = x.code
join charger_models m on m.model = x.model;

-- ───────────────────────────── 5 · connectors ───────────────────────────────
-- Two CCS2 guns per unit, numbered from 1, and the bay the driver reads is the
-- connector's own public id. Bays are numbered per SITE in unit order, which
-- reproduces UNITS' bay lists exactly: ACC-U01 → bays 1,2 … TEM-U01 → bays 1,2.
-- The bay uuid is derived from the bay's ordinal so it stays deterministic.
insert into connectors (id, charger_id, site_id, ocpp_connector_id, bay_no, bay_id,
                        standard, format, rated_kw, published, published_at,
                        published_by, requested_by, sticker_applied_at, sticker_applied_by)
select ('d0000000-0000-4000-8000-' || lpad(b.ordinal::text, 12, '0'))::uuid,
       b.charger_id, b.site_id, b.gun, b.bay_no,
       'SPR-' || b.code || '-' || lpad(b.bay_no::text, 2, '0'),
       'CCS2', 'cable', b.max_kw,
       true, b.live_since,
       'f0000000-0000-4000-8000-000000000001'::uuid,   -- opened by Operations
       'f0000000-0000-4000-8000-000000000002'::uuid,   -- built by the technician (A10)
       b.live_since,
       'f0000000-0000-4000-8000-000000000002'::uuid
from (
  select ch.id as charger_id, ch.site_id, s.code, m.max_kw,
         s.live_since::timestamptz as live_since,
         g.gun,
         row_number() over (partition by s.id order by ch.ocpp_identity, g.gun) as bay_no,
         row_number() over (order by s.code, ch.ocpp_identity, g.gun)           as ordinal
  from chargers ch
  join sites s          on s.id = ch.site_id
  join charger_models m on m.id = ch.model_id
  cross join generate_series(1, 2) as g(gun)
) b;

-- ─────────────────────────────── 6 · tariff ─────────────────────────────────
-- Standard: GHS 5.5000/kWh · GHS 2.00 a session · GHS 0.50 a minute idle after
-- 10 minutes' grace. Published 18 Aug 2026 by Operations, approved by the Owner
-- — the two-person rule in the tariffs CHECK. idle_cap stays null until Spero
-- answers BUILD-PLAN §10.6.
insert into tariffs (id, name, energy_per_kwh, session_fee, idle_per_min, idle_grace_min,
                     idle_cap, state, effective_from, published_by, approved_by, published_at)
values ('e0000000-0000-4000-8000-000000000001','Standard',
        5.5000, 2.00, 0.50, 10, null, 'published', '2026-08-18 00:00+00',
        'f0000000-0000-4000-8000-000000000001',
        'f0000000-0000-4000-8000-000000000006',
        '2026-08-18 00:00+00');

-- every bay has charged at Standard since its site went live
insert into connector_tariffs (connector_id, tariff_id, during)
select c.id, 'e0000000-0000-4000-8000-000000000001'::uuid,
       tstzrange(s.live_since::timestamptz, null, '[)')
from connectors c join sites s on s.id = c.site_id;

-- ─────────────────────────── 7 · drivers and cars ───────────────────────────
-- DRIVERS (c-adm); d1 is WHO from c-data, so the app and the console agree.
-- ocpp_id_tag is the tag the charger authorises against — it is not the phone
-- number, and the prototype has none, so a stable SPRDnnnn tag is issued here.
-- DRIVERS.st (ok / low / new) is a derived display state, not an account state;
-- every account is active.
insert into drivers (id, auth_uid, msisdn, ocpp_id_tag, first_name, last_name,
                     momo_msisdn, default_psp, payment_label, joined_on, state) values
  ('10000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000001',
   '+233245128842','SPRD0001','Theophilus','Adjei','+233245128842','mtn_momo',
   'MTN MoMo ···8842','2026-08-18','active'),
  ('10000000-0000-4000-8000-000000000002','91000000-0000-4000-8000-000000000002',
   '+233208841170','SPRD0002','Ama','Boateng','+233208841170','mtn_momo',
   'MTN MoMo ···1170','2026-09-02','active'),
  ('10000000-0000-4000-8000-000000000003','91000000-0000-4000-8000-000000000003',
   '+233553107742','SPRD0003','Kwesi','Mensah','+233553107742','mtn_momo',
   'MTN MoMo ···7742','2026-08-27','active'),
  ('10000000-0000-4000-8000-000000000004','91000000-0000-4000-8000-000000000004',
   '+233274469025','SPRD0004','Naa','Lamptey',null,'card',
   'Visa ··· 7731','2026-09-11','active'),
  ('10000000-0000-4000-8000-000000000005','91000000-0000-4000-8000-000000000005',
   '+233240083361','SPRD0005','Yaw','Darko',null,'telecel_cash',
   'Telecel Cash ···3361','2026-09-14','active'),
  ('10000000-0000-4000-8000-000000000006','91000000-0000-4000-8000-000000000006',
   '+233265192284','SPRD0006','Abena','Frimpong','+233265192284','mtn_momo',
   'MTN MoMo ···2284','2026-09-05','active'),
  ('10000000-0000-4000-8000-000000000007','91000000-0000-4000-8000-000000000007',
   '+233246639014','SPRD0007','Esi','Owusu','+233246639014','mtn_momo',
   'MTN MoMo ···9014','2026-08-21','active'),
  ('10000000-0000-4000-8000-000000000008','91000000-0000-4000-8000-000000000008',
   '+233532287760','SPRD0008','Kojo','Antwi',null,'at_money',
   'AT Money ···7760','2026-08-30','active');

insert into vehicle_catalogue (id, make, model, usable_kwh, standard, km_per_kwh) values
  ('21000000-0000-4000-8000-000000000001','BYD','Atto 3', 60.5, 'CCS2', 5.80);

-- VEHICLES has exactly one car — d1's. No other driver's car is in either
-- model, and a figure the model cannot supply is absent rather than invented.
insert into vehicles (id, driver_id, catalogue_id, nickname, make, model,
                      usable_kwh, standard, km_per_kwh, plate, is_default) values
  ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',
   '21000000-0000-4000-8000-000000000001','BYD Atto 3','BYD','Atto 3',
   60.5,'CCS2',5.80,'GR 4821-24',true);

insert into wallets (id, driver_id)
select ('30000000-0000-4000-8000-' || lpad(right(d.id::text, 1), 12, '0'))::uuid, d.id
from drivers d;

-- ────────────────────────── 8 · the six charges ─────────────────────────────
-- SESSIONS (c-data), which are d1's September. Measured facts only: the bay, the
-- clock, the meter registers and the idle the meter can evidence. The money is
-- computed by the close trigger, which is why no amount appears below.
--
--   seq 12 · 14 Sep · SPR-ACC-01 · 41 min · 24.8 kWh · SoC 31 → 72
--   seq  8 · 11 Sep · SPR-ACC-02 · 46 min · 28.2 kWh
--   seq  5 · 09 Sep · SPR-MAL-01 · 38 min · 22.1 kWh
--   seq  7 · 06 Sep · SPR-TEM-01 · 58 min · 41.3 kWh
--   seq  3 · 03 Sep · SPR-RDG-01 · 64 min · 36.2 kWh · 6 billable idle minutes
--   seq  2 · 01 Sep · SPR-ACC-01 · 52 min · 31.4 kWh
--
-- soc_end is derived from the energy and the car's 60.5 kWh pack, exactly as
-- sSoc() derives it, so it cannot disagree with the app. The 14 Sep charge is
-- the one the console shows live as T-2409141201; here it is its closed form —
-- the two are the same charge and the bay's EXCLUDE constraint would refuse both.
insert into sessions (id, reference, connector_id, charger_id, site_id, driver_id,
                      vehicle_id, id_tag, ocpp_transaction_id, tariff_id,
                      started_at, ended_at, meter_start_wh, meter_stop_wh,
                      last_meter_at, draw_stopped_at, idle_seconds,
                      idle_accrued_seconds, soc_start, soc_end, state)
select x.id::uuid, x.reference, c.id, c.charger_id, c.site_id,
       '10000000-0000-4000-8000-000000000001'::uuid,
       '20000000-0000-4000-8000-000000000001'::uuid,
       'SPRD0001', x.ocpp_tx, 'e0000000-0000-4000-8000-000000000001'::uuid,
       x.ended_at - make_interval(mins => x.mins), x.ended_at,
       x.meter_start, x.meter_start + x.energy_wh,
       x.ended_at,
       case when x.idle_seconds > 0
            then x.ended_at - make_interval(secs => x.idle_seconds + 600) end,  -- + grace
       x.idle_seconds, x.idle_seconds,
       x.soc_start,
       x.soc_start + round(x.energy_wh / 1000.0 / v.usable_kwh * 100)::int,
       'closed'
from (values
  ('40000000-0000-4000-8000-000000000001','SPR-24091412','SPR-ACC-01', 24091412::bigint,
   '2026-09-14 14:12+00'::timestamptz, 41, 24800::bigint, 1006400::bigint, 31, 0),
  ('40000000-0000-4000-8000-000000000002','SPR-24091108','SPR-ACC-02', 24091108,
   '2026-09-11 18:46+00', 46, 28200,  388100, 24, 0),
  ('40000000-0000-4000-8000-000000000003','SPR-24090905','SPR-MAL-01', 24090905,
   '2026-09-09 13:18+00', 38, 22100,  221500, 38, 0),
  ('40000000-0000-4000-8000-000000000004','SPR-24090607','SPR-TEM-01', 24090607,
   '2026-09-06 10:10+00', 58, 41300,   96400, 14, 0),
  ('40000000-0000-4000-8000-000000000005','SPR-24090303','SPR-RDG-01', 24090303,
   '2026-09-03 20:24+00', 64, 36200,   54900, 22, 360),
  ('40000000-0000-4000-8000-000000000006','SPR-24090102','SPR-ACC-01', 24090102,
   '2026-09-01 07:57+00', 52, 31400,  412300, 29, 0)
) as x(id, reference, bay_id, ocpp_tx, ended_at, mins, energy_wh, meter_start,
       soc_start, idle_seconds)
join connectors c on c.bay_id = x.bay_id
cross join (select usable_kwh from vehicles
             where id = '20000000-0000-4000-8000-000000000001') v;

-- Meter evidence, interpolated from each session's own measured endpoints at the
-- unit's 60-second sample interval, thinned to ten minutes for the seed. These
-- are the rows every amount above traces back to.
-- Energy is interpolated over the DRAWING window (start → draw_stopped_at, or
-- the end where the car never idled) and stays flat afterwards, so the 03 Sep
-- session's last readings evidence a parked car at 0 kW — which is what makes
-- its six idle minutes billable at all.
with pts as (
  select s.id as session_id, s.started_at, s.meter_start_wh, s.energy_wh,
         s.soc_start, s.soc_end,
         coalesce(s.draw_stopped_at, s.ended_at) as draw_end,
         least(s.started_at + make_interval(mins => g.n * 10), s.ended_at) as taken_at,
         round(s.energy_wh * 3600.0
               / extract(epoch from (coalesce(s.draw_stopped_at, s.ended_at) - s.started_at)))::int
           as draw_w
  from sessions s
  cross join lateral generate_series(
         0, ceil(extract(epoch from (s.ended_at - s.started_at)) / 600)::int) as g(n)
)
insert into meter_values (session_id, taken_at, energy_wh, power_w, soc, raw)
select distinct on (p.session_id, p.taken_at)
       p.session_id, p.taken_at,
       p.meter_start_wh + round(p.energy_wh * f.frac)::bigint,
       case when f.frac >= 1 then 0 else p.draw_w end,
       p.soc_start + round((p.soc_end - p.soc_start) * f.frac)::int,
       jsonb_build_object('measurand','Energy.Active.Import.Register','context','Sample.Periodic')
from pts p
cross join lateral (select least(
         extract(epoch from (p.taken_at - p.started_at))
       / extract(epoch from (p.draw_end  - p.started_at)), 1.0) as frac) f
on conflict (session_id, taken_at) do nothing;   -- a replayed MeterValues is harmless

-- ─────────────────────────── 9 · the wallet ledger ──────────────────────────
-- d1's wallet reconstructs to BAL = GHS 412.60 at the moment the 14 Sep charge
-- starts, which is the figure c-data publishes and every screen quotes.
--
-- Working, so the opening figure is not a magic number:
--   five settled charges  01 + 03 + 06 + 09 + 11 Sep  = GHS 888.60 out
--   six GHS 200 top-ups (one of them the 12 Sep top-up
--   the app's notification list shows)                = GHS 1 200.00 in
--   412.60 + 888.60 − 1 200.00                        = GHS 101.20 opening
-- The opening row is the balance carried in when the account was migrated at
-- launch on 18 Aug; it is the one amount here not printed in a prototype, and
-- it exists only to make the published balance reconstruct exactly.
--
-- The other seven wallets carry one opening movement each, equal to the balance
-- DRIVERS publishes, because the prototype gives them no history.
--
-- Rows are inserted strictly in time order: the ledger trigger computes
-- balance_after and refuses a backdated movement.
do $$
declare r record;
begin
  for r in
    with d1 as (select id as wallet_id from wallets
                 where driver_id = '10000000-0000-4000-8000-000000000001')
    -- the opening balance
    select (select wallet_id from d1) as wallet_id,
           '2026-08-18 09:00+00'::timestamptz as occurred_at,
           'adjustment'::movement_kind as kind, 101.20 as amount_in, 0 as amount_out,
           null::uuid as session_id,
           'Opening balance carried in at launch (18 Aug 2026)' as memo
    union all
    -- the top-ups
    select (select wallet_id from d1), t.at, 'topup', 200.00, 0, null,
           'Top up · MTN MoMo ···8842'
    from (values ('2026-08-31 09:00+00'::timestamptz),('2026-09-02 09:00+00'),
                 ('2026-09-05 09:00+00'),('2026-09-08 09:00+00'),
                 ('2026-09-10 09:00+00'),('2026-09-12 09:00+00')) as t(at)
    union all
    -- the charges, read back from the computed lines. No amount is typed.
    select (select wallet_id from d1), s.ended_at, 'charge', 0, sc.total, s.id,
           'Charge ' || s.reference
    from sessions s join session_charges sc on sc.session_id = s.id
    where s.driver_id = '10000000-0000-4000-8000-000000000001'
    union all
    -- every other driver's published balance, as one opening movement
    select w.id, (d.joined_on + time '09:00') at time zone 'UTC', 'adjustment',
           x.bal, 0, null, 'Opening balance carried in at launch'
    from (values ('10000000-0000-4000-8000-000000000002'::uuid,  68.00),
                 ('10000000-0000-4000-8000-000000000003',         5.20),
                 ('10000000-0000-4000-8000-000000000004',       240.00),
                 ('10000000-0000-4000-8000-000000000005',        95.40),
                 ('10000000-0000-4000-8000-000000000006',       310.00),
                 ('10000000-0000-4000-8000-000000000007',       142.80),
                 ('10000000-0000-4000-8000-000000000008',        76.50)) as x(driver_id, bal)
    join drivers d on d.id = x.driver_id
    join wallets w on w.driver_id = x.driver_id
    order by 1, 2
  loop
    insert into wallet_movements (wallet_id, occurred_at, kind, amount_in, amount_out,
                                  session_id, memo)
    values (r.wallet_id, r.occurred_at, r.kind, r.amount_in, r.amount_out,
            r.session_id, r.memo);
  end loop;
end $$;

-- ───────────────────────── 10 · bay state at 14:12 ──────────────────────────
-- The console's clock is 14 Sep 14:12. No session is open in this seed (the six
-- above are closed), so availability derives to: Kotoka 8 free · Accra Mall 6 ·
-- Ridge Tower 3 free and 1 faulted · Tema 2 offline. The prototype publishes
-- 6 / 1 / 3 / 0 because it also carries eight open transactions, which this
-- phase does not seed — and could not, since one of them is the 14 Sep charge
-- above and the bay's EXCLUDE constraint refuses the same charge twice.
--
-- Tema's two bays are given NO row on purpose: the site stopped answering at
-- 11:20 (fault F-241) and a charger that is not talking has no state. That is
-- what v_connector_state reads as 'offline'.
insert into connector_state (connector_id, op_state, error_code, power_w, as_at)
select c.id,
       case when c.bay_id = 'SPR-RDG-01' then 'Faulted'::connector_op_state
            else 'Available' end,
       case when c.bay_id = 'SPR-RDG-01' then 'ConnectorLockFailure' end,
       0,
       case when c.bay_id = 'SPR-RDG-01' then '2026-09-14 09:12+00'::timestamptz
            else '2026-09-14 14:12+00' end
from connectors c
join sites s on s.id = c.site_id
where s.code <> 'TEM';

-- ─────────────────────────────── 11 · faults ────────────────────────────────
-- FAULTS (c-adm), verbatim, including the vendor's own codes.
-- Two prototype inconsistencies are carried but not reproduced:
--   • F-241 lists bays [1,2,3,4,5] at a site that has two. Only the two that
--     exist are referenced.
--   • F-233 says "firmware behind the minimum" at Kotoka bay 4, whose unit
--     (SPR-ACC-U02) reports V1.0.6. The units actually behind are SPR-RDG-U02
--     and SPR-TEM-U01 on V1.0.4, so charger_id is left null rather than
--     asserting a unit the console contradicts.
insert into faults (id, reference, severity, summary, site_id, charger_id,
                    connector_ids, vendor_code, inference, since, state,
                    acked_by, acked_at, cleared_at, cleared_by)
select x.id::uuid, x.reference, x.severity, x.summary, s.id, x.charger_id,
       coalesce(x.bays, '{}'::uuid[]), x.vendor_code, x.inference, x.since, x.state,
       x.acked_by, x.acked_at, x.cleared_at, x.cleared_by
from (values
  ('50000000-0000-4000-8000-000000000001','F-241','critical'::fault_severity,
   'No answer from the whole site','TEM',
   'c0000000-0000-4000-8000-000000000010'::uuid,
   (select array_agg(id order by bay_no) from connectors
     where site_id = (select id from sites where code='TEM')),
   null::text,
   'Both bays stopped within 40 seconds of each other. That pattern is a site power cut, not two faults.',
   '2026-09-14 11:20+00'::timestamptz,'open'::fault_state,
   null::uuid, null::timestamptz, null::timestamptz, null::text),

  ('50000000-0000-4000-8000-000000000002','F-242','major',
   'Session not drawing, no readings','MAL',
   'c0000000-0000-4000-8000-000000000006',
   (select array_agg(id) from connectors where bay_id = 'SPR-MAL-03'),
   null, null, '2026-09-14 13:34+00','open', null, null, null, null),

  ('50000000-0000-4000-8000-000000000003','F-238','major',
   'Cable will not lock','RDG',
   'c0000000-0000-4000-8000-000000000008',
   (select array_agg(id) from connectors where bay_id = 'SPR-RDG-01'),
   'ConnectorLockFailure', null, '2026-09-14 09:12+00','ack',
   'f0000000-0000-4000-8000-000000000003','2026-09-14 09:40+00', null, null),

  ('50000000-0000-4000-8000-000000000004','F-240','minor',
   'Unit ran hot and reduced power','MAL',
   'c0000000-0000-4000-8000-000000000007',
   (select array_agg(id) from connectors where bay_id = 'SPR-MAL-06'),
   'HighTemperature', null, '2026-09-14 12:48+00','cleared',
   null, null, '2026-09-14 13:02+00','charger'),

  ('50000000-0000-4000-8000-000000000005','F-233','minor',
   'Firmware behind the minimum','ACC', null,
   (select array_agg(id) from connectors where bay_id = 'SPR-ACC-04'),
   null, null, '2026-09-13 00:00+00','ack',
   'f0000000-0000-4000-8000-000000000002','2026-09-13 16:10+00', null, null)
) as x(id, reference, severity, summary, code, charger_id, bays, vendor_code,
       inference, since, state, acked_by, acked_at, cleared_at, cleared_by)
join sites s on s.code = x.code;

-- ────────────────────────────── 12 · audit log ──────────────────────────────
-- AUDIT (c-adm). Actions are namespaced so the finance / operations split in
-- the audit policy ('money.%') reads them correctly.
insert into audit_log (at, actor_staff, actor_label, role_at_time, action, target,
                       source_ip, reference) values
  ('2026-09-14 13:41:06+00','f0000000-0000-4000-8000-000000000002','Kofi Asante',
   'technician','credential.generate','SPR-ACC-U04','41.210.14.8','A4'),
  ('2026-09-14 11:22:40+00', null, 'system', null,
   'alert.send','F-241', null,'SMS +233 24 512 8842 · delivered'),
  ('2026-09-14 09:12:18+00','f0000000-0000-4000-8000-000000000004','Gifty Mensah',
   'finance','money.day_close','13 Sep · MTN MoMo','41.210.9.210','GHS 2,272.03');

commit;
