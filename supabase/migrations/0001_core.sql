-- ════════════════════════════════════════════════════════════════════════════
-- SPERO Charge — 0001_core.sql — phase 1 schema.
--
-- Realises BUILD-PLAN.md §2 ("The data model") for the tables phase 1 needs.
-- Figures and identities come from the two prototype models, which are the
-- specification:
--   parts/c-data.html  — the driver app (TARIFF 5.50, FEE 2.00, IDLE 0.50,
--                        GRACE 10, STATIONS, SESSIONS, VEHICLES, baysFor())
--   parts/c-adm.html   — the console (UNITS, MODELS, SITE_META, TEAM, DRIVERS)
--
-- Four rules this file enforces so the application cannot (BUILD-PLAN §2.1):
--   1. Money is numeric(12,2) GHS. No float, no minor units, no second currency.
--   2. Meter values are evidence; money is COMPUTED at close from the tariff in
--      force at start, written once to session_charges, never typed, never
--      recomputed. total = energy + fee + idle is a CHECK, not a convention.
--   3. Occupancy is derived (v_connector_state / v_site_availability). There is
--      no `free` column anywhere.
--   4. audit_log, meter_values and wallet_movements are append-only: a trigger
--      raises on UPDATE or DELETE, and RLS grants neither.
--
-- Naming collision, per §2: `sessions` is one charging session (the OCPP
-- integer lives in sessions.ocpp_transaction_id). The word "transaction" is
-- never used for a charge.
--
-- Local note: `auth.users`, `auth.uid()` and the roles anon / authenticated /
-- service_role are Supabase's. scripts/local_stubs.sql creates minimal stand-ins
-- so this migration applies to a plain PostgreSQL 16 cluster unchanged.
-- ════════════════════════════════════════════════════════════════════════════

create extension if not exists pgcrypto;    -- gen_random_uuid()
create extension if not exists citext;      -- case-insensitive e-mail
create extension if not exists btree_gist;  -- uuid = inside the EXCLUDE constraints

-- ─────────────────────────────────── enums ──────────────────────────────────
create type staff_role         as enum ('technician','operator','operations','finance','host','owner');
create type charger_state      as enum ('draft','commissioning','live','suspended','retired');
create type connector_standard as enum ('CCS2','CHAdeMO','Type2');
create type connector_format   as enum ('socket','cable');
create type connector_op_state as enum ('Available','Preparing','Charging','SuspendedEV',
                                        'SuspendedEVSE','Finishing','Reserved','Unavailable','Faulted');
create type ocpp_version       as enum ('1.6J','2.0.1');
create type session_state      as enum ('starting','charging','suspended','finishing','closed','aborted');
create type fault_severity     as enum ('critical','major','minor');
create type fault_state        as enum ('open','ack','cleared','closed');
create type psp                as enum ('mtn_momo','telecel_cash','at_money','card');
create type movement_kind      as enum ('topup','charge','refund','credit','reversal','adjustment');

-- ═══════════════════════════════════ estate ═════════════════════════════════

create table sites (
  id                uuid primary key default gen_random_uuid(),
  code              text not null unique check (code ~ '^[A-Z]{3}$'),  -- ACC MAL RDG TEM
  name              text not null,                                     -- Kotoka Airport Hub
  area              text not null,                                     -- Airport City · Accra
  lat               numeric(9,6),
  lon               numeric(9,6),
  open_24h          boolean not null default false,
  opens             time,
  closes            time,
  power_ceiling_kw  numeric(6,1) not null check (power_ceiling_kw > 0),
  power_source      text not null default 'grid'
                    check (power_source in ('grid','grid+generator','grid+bess')),
  host_name         text,
  host_share        numeric(5,4) not null default 0 check (host_share between 0 and 0.5),
  live_since        date,
  state             text not null default 'active'
                    check (state in ('active','suspended','retired')),
  created_at        timestamptz not null default now(),
  check (open_24h or (opens is not null and closes is not null)),
  check (host_share = 0 or host_name is not null)
);
comment on table sites is 'One forecourt. Four of them: Kotoka Airport Hub, Accra Mall, Ridge Tower, Tema Motorway.';

create table charger_models (
  id              uuid primary key default gen_random_uuid(),
  vendor          text not null,
  model           text not null,
  current_type    text not null check (current_type in ('ac','dc')),
  max_kw          numeric(6,1) not null check (max_kw > 0),
  phases          smallint check (phases in (1,3)),
  sockets         smallint not null check (sockets between 1 and 4),
  standards       connector_standard[] not null check (cardinality(standards) > 0),
  amps_continuous smallint check (amps_continuous > 0),   -- BESCORE: 250 A
  amps_boost      smallint check (amps_boost > 0),        -- datasheet "250A(Boost 400A)"
  volts_min       smallint check (volts_min > 0),         -- 150 V
  volts_max       smallint check (volts_max > 0),         -- 1000 V
  shares_pool     boolean not null default false,         -- two guns, one power pool
  min_firmware    text not null,
  ocpp_versions   ocpp_version[] not null check (cardinality(ocpp_versions) > 0),
  supports_mtls   boolean not null default false,
  setup_method    text not null check (setup_method in ('screen','bluetooth-app','web','usb')),
  proven_on_201   boolean not null default false,
  unique (vendor, model),
  check (volts_max is null or volts_min is null or volts_max > volts_min),
  check (cardinality(standards) = sockets)
);
comment on table charger_models is 'The hardware catalogue a technician picks from, so nobody types a power rating: BSC-S18BCC 180 kW and BSC-S24BCC 240 kW.';

-- ═══════════════════════════ staff, roles and scope ═════════════════════════
-- staff is declared before chargers because chargers.held_by points at it.

create table roles (
  key          staff_role primary key,
  rank         smallint not null unique,
  label        text not null,
  refund_limit numeric(12,2),      -- null = unlimited; ADMIN-SIMPLIFY §7
  credit_limit numeric(12,2)
);
comment on table roles is 'The six roles as data, with the money limits of ADMIN-SIMPLIFY §7, so RLS and the UI read one source.';

insert into roles (key, rank, label, refund_limit, credit_limit) values
  ('host',       0, 'Site host',  null, null),
  ('technician', 1, 'Technician', null, null),
  ('operator',   2, 'Operator',     50,   50),
  ('operations', 3, 'Operations',  500,  500),
  ('finance',    4, 'Finance',    null, null),
  ('owner',      5, 'Owner',      null, null);

create table staff (
  id                  uuid primary key default gen_random_uuid(),
  auth_uid            uuid unique references auth.users(id),
  msisdn              text not null unique check (msisdn ~ '^\+233[2-5][0-9]{8}$'),
  email               citext unique,
  name                text not null,
  role                staff_role not null references roles(key),
  all_sites           boolean not null default false,
  state               text not null default 'invited'
                      check (state in ('invited','active','suspended')),
  invited_by          uuid references staff(id),
  role_changed_reason text,
  last_seen_at        timestamptz,
  created_at          timestamptz not null default now()
);
comment on table staff is 'One person who signs in to the console, and the single role that decides what they may see. The six of TEAM.';

create table staff_sites (
  staff_id uuid not null references staff(id) on delete cascade,
  site_id  uuid not null references sites(id),
  primary key (staff_id, site_id)
);
comment on table staff_sites is 'Which sites a staff member is scoped to when all_sites is false — the site host is scoped to exactly one.';

-- ═══════════════════ chargers (OCPP charge points) and bays ═════════════════

create table chargers (
  id                 uuid primary key default gen_random_uuid(),
  -- one OCPP charge point = one identity on the wire, e.g. SPR-ACC-U01
  ocpp_identity      text not null unique check (ocpp_identity ~ '^[A-Za-z0-9._-]{1,48}$'),
  site_id            uuid not null references sites(id),
  model_id           uuid not null references charger_models(id),
  serial_plate       text not null unique,      -- typed off the rating plate
  serial_reported    text,                      -- what the charger says at boot
  firmware_reported  text,
  ocpp_version       ocpp_version not null default '1.6J',
  security_profile   smallint not null default 2 check (security_profile in (2,3)),
  heartbeat_s        int not null default 300 check (heartbeat_s > 0),
  meter_sample_s     int not null default 60 check (meter_sample_s > 0),
  state              charger_state not null default 'draft',
  asset_tag          text,
  photo_plate        text,
  photo_insitu       text,
  commissioning_step smallint not null default 1 check (commissioning_step between 1 and 8),
  held_by            uuid references staff(id),
  held_at            timestamptz,
  created_by         uuid references staff(id),
  created_at         timestamptz not null default now(),
  unique (id, site_id),                         -- lets connectors carry a checked site_id
  check ((held_by is null) = (held_at is null))
);
comment on table chargers is 'One OCPP charge point — one BESCORE floor-standing unit with its own identity, serial and firmware. Ten of them.';

create table connectors (
  id                 uuid primary key default gen_random_uuid(),
  charger_id         uuid not null,
  site_id            uuid not null,
  ocpp_connector_id  smallint not null check (ocpp_connector_id between 1 and 4),  -- numbered from 1
  bay_no             smallint not null check (bay_no > 0),       -- painted on the ground
  -- the public identity: what the QR sticker prints and the driver reads
  bay_id             text not null unique check (bay_id ~ '^SPR-[A-Z]{3}-[0-9]{2}$'),
  standard           connector_standard not null,
  format             connector_format not null default 'cable',
  rated_kw           numeric(6,1) not null check (rated_kw > 0),
  published          boolean not null default false,
  published_at       timestamptz,
  published_by       uuid references staff(id),
  requested_by       uuid references staff(id),
  sticker_applied_at timestamptz,
  sticker_applied_by uuid references staff(id),
  retired_at         timestamptz,
  foreign key (charger_id, site_id) references chargers(id, site_id),
  unique (charger_id, ocpp_connector_id),
  unique (site_id, bay_no),
  -- A10: whoever built it may not be the one who opens it to drivers
  check (not published or (published_by is not null
         and requested_by is distinct from published_by))
);
comment on table connectors is 'One bay — one gun on a charge point. SPR-ACC-01 is a bay; SPR-ACC-U01 is the unit it hangs on. Twenty of them.';

-- A3 as a rule rather than a form hint: a bay may not be published faster than
-- the site it stands on.
create function connectors_clamp() returns trigger
language plpgsql as $$
declare v_ceiling numeric(6,1);
begin
  select power_ceiling_kw into v_ceiling from sites where id = new.site_id;
  if new.rated_kw > v_ceiling then
    raise exception 'bay % rated % kW exceeds the % kW ceiling of its site',
      new.bay_id, new.rated_kw, v_ceiling;
  end if;
  return new;
end $$;

create trigger t_connectors_clamp before insert or update on connectors
  for each row execute function connectors_clamp();

-- ═══════════════════════════════ tariffs ════════════════════════════════════

create table tariffs (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  energy_per_kwh numeric(8,4) not null check (energy_per_kwh >= 0),
  session_fee    numeric(8,2) not null default 0 check (session_fee >= 0),
  idle_per_min   numeric(8,2) not null default 0 check (idle_per_min >= 0),
  idle_grace_min smallint not null default 10 check (idle_grace_min >= 0),
  idle_cap       numeric(8,2) check (idle_cap is null or idle_cap > 0),
  currency       char(3) not null default 'GHS' check (currency = 'GHS'),
  state          text not null default 'draft' check (state in ('draft','published','ended')),
  effective_from timestamptz,
  effective_to   timestamptz,
  created_from   uuid references tariffs(id),   -- a change is a new row, never an edit
  published_by   uuid references staff(id),
  approved_by    uuid references staff(id),
  published_at   timestamptz,
  created_at     timestamptz not null default now(),
  -- publishing a price takes two people, and never the same one twice
  check (state <> 'published' or (effective_from is not null
         and published_by is not null and approved_by is not null
         and approved_by <> published_by)),
  check (energy_per_kwh > 0 or effective_to is not null),   -- a free bay must end
  check (effective_to is null or effective_from is null or effective_to > effective_from)
);
comment on table tariffs is 'A published price, immutable once live: GHS/kWh, session fee, idle per minute and its grace. Standard is 5.50 / 2.00 / 0.50 after 10 min.';

create table connector_tariffs (
  id           uuid primary key default gen_random_uuid(),
  connector_id uuid not null references connectors(id),
  tariff_id    uuid not null references tariffs(id),
  during       tstzrange not null,
  -- one price per bay at a time. The database refuses the overlap.
  exclude using gist (connector_id with =, during with &&)
);
comment on table connector_tariffs is 'Which tariff a bay charged at, and when — the history a closed session is priced against.';

-- ═══════════════════════ drivers, vehicles, wallets ═════════════════════════

create table drivers (
  id               uuid primary key default gen_random_uuid(),
  auth_uid         uuid unique references auth.users(id),
  msisdn           text not null unique check (msisdn ~ '^\+233[2-5][0-9]{8}$'),
  -- OCPP authorises against a tag, not a phone number. One tag, one driver.
  ocpp_id_tag      text not null unique check (ocpp_id_tag ~ '^[A-Za-z0-9._-]{1,20}$'),
  first_name       text,
  last_name        text,
  email            citext unique,
  momo_msisdn      text check (momo_msisdn ~ '^\+233[2-5][0-9]{8}$'),
  default_psp      psp not null default 'mtn_momo',
  payment_label    text,                 -- 'MTN MoMo ···8842' — masked, for display
  charge_limit_pct smallint not null default 80
                   check (charge_limit_pct between 50 and 100 and charge_limit_pct % 5 = 0),
  state            text not null default 'active'
                   check (state in ('active','blocked','deletion_pending','deleted')),
  blocked_reason   text,
  blocked_by       uuid references staff(id),
  joined_on        date,
  created_at       timestamptz not null default now(),
  deletion_requested_at timestamptz,
  deleted_at       timestamptz,
  check (state <> 'blocked' or blocked_reason is not null)
);
comment on table drivers is 'One driver account. The phone number is the identity; ocpp_id_tag is what the charger authorises.';

create table vehicle_catalogue (
  id         uuid primary key default gen_random_uuid(),
  make       text not null,
  model      text not null,
  usable_kwh numeric(5,1) not null check (usable_kwh > 0),
  standard   connector_standard not null,
  km_per_kwh numeric(4,2) not null check (km_per_kwh > 0),
  unique (make, model)
);
comment on table vehicle_catalogue is 'Known cars, so range and state-of-charge estimates never depend on a driver typing a battery size.';

create table vehicles (
  id           uuid primary key default gen_random_uuid(),
  driver_id    uuid not null references drivers(id) on delete cascade,
  catalogue_id uuid references vehicle_catalogue(id),   -- null = entered by hand
  nickname     text,
  make         text not null,
  model        text not null,
  usable_kwh   numeric(5,1) not null check (usable_kwh > 0),
  standard     connector_standard not null,
  km_per_kwh   numeric(4,2) not null check (km_per_kwh > 0),
  plate        text,
  is_default   boolean not null default false,
  created_at   timestamptz not null default now()
);
comment on table vehicles is 'A driver''s car, with the battery and efficiency every km and SoC figure in the app is derived from.';

create unique index one_default_vehicle on vehicles (driver_id) where is_default;

create table wallets (
  id              uuid primary key default gen_random_uuid(),
  driver_id       uuid not null unique references drivers(id),
  balance         numeric(12,2) not null default 0,   -- a cache of wallet_movements
  reserved        numeric(12,2) not null default 0 check (reserved >= 0),
  overdraft_floor numeric(12,2) not null default 0 check (overdraft_floor >= 0),
  state           text not null default 'active' check (state in ('active','frozen')),
  updated_at      timestamptz not null default now(),
  check (balance >= -overdraft_floor)
);
comment on table wallets is 'One prepaid wallet per driver. balance is a cache; wallet_movements is the truth, and v_wallet_proof compares them.';

-- ═══════════════════════════════ sessions ═══════════════════════════════════

create table sessions (
  id                  uuid primary key default gen_random_uuid(),
  reference           text not null unique,        -- SPR-24091412, printed on the receipt
  connector_id        uuid not null references connectors(id),
  charger_id          uuid not null references chargers(id),
  site_id             uuid not null references sites(id),
  driver_id           uuid references drivers(id), -- null for a staff or test charge
  vehicle_id          uuid references vehicles(id),
  id_tag              text,                        -- the tag the charger authorised
  ocpp_transaction_id bigint,
  -- the tariff in force when it STARTED. Money is computed against this row and
  -- never against today's price.
  tariff_id           uuid not null references tariffs(id),
  started_at          timestamptz not null,        -- charger clock, offset-corrected
  started_received_at timestamptz not null default now(),
  ended_at            timestamptz,
  stop_reason         text,                        -- OCPP Reason, verbatim
  -- measured facts only. No money on this table.
  meter_start_wh      bigint not null check (meter_start_wh >= 0),
  meter_stop_wh       bigint check (meter_stop_wh >= 0),
  energy_wh           bigint generated always as (meter_stop_wh - meter_start_wh) stored,
  last_meter_at       timestamptz,                 -- the evidence clock
  draw_stopped_at     timestamptz,                 -- first 0 kW reading
  -- idle_seconds is what the METER can evidence (grace already deducted) and is
  -- what gets billed; idle_accrued_seconds is what the CLOCK said and is what
  -- the driver is shown while parked. Billing the difference is forbidden.
  idle_seconds        int not null default 0 check (idle_seconds >= 0),
  idle_accrued_seconds int not null default 0 check (idle_accrued_seconds >= 0),
  soc_start           smallint check (soc_start between 0 and 100),
  soc_end             smallint check (soc_end between 0 and 100),
  state               session_state not null default 'starting',
  reconstructed       boolean not null default false,
  is_test             boolean not null default false,
  closed_by_staff     uuid references staff(id),
  close_reason        text,
  during              tstzrange generated always as
                      (tstzrange(started_at, ended_at, '[)')) stored,
  created_at          timestamptz not null default now(),
  unique (charger_id, ocpp_transaction_id),
  -- energy cannot go backwards
  check (meter_stop_wh is null or meter_stop_wh >= meter_start_wh),
  -- a stopped session needs a stop reading
  check (state not in ('closed','aborted') or (ended_at is not null and meter_stop_wh is not null)),
  check (ended_at is null or ended_at >= started_at),
  check (closed_by_staff is null or close_reason is not null),
  check (idle_seconds <= idle_accrued_seconds),
  check (soc_end is null or soc_start is null or soc_end >= soc_start),
  -- one bay cannot run two charges at once. An open session has an unbounded
  -- range, so a second open session on the same bay overlaps it and is refused.
  exclude using gist (connector_id with =, during with &&)
);
comment on table sessions is 'One charging session: the measured facts (times, meter readings, idle) and the tariff in force at start. Never money.';

create index sessions_driver_recent_idx on sessions (driver_id, started_at desc);
create index sessions_site_live_idx     on sessions (site_id, started_at desc)
  where state <> 'closed';                              -- console: live sessions by site
create index sessions_open_connector_idx on sessions (connector_id)
  where state in ('starting','charging','suspended','finishing');
create index sessions_site_recent_idx   on sessions (site_id, started_at desc);

create table meter_values (
  session_id  uuid not null references sessions(id) on delete cascade,
  taken_at    timestamptz not null,
  received_at timestamptz not null default now(),
  energy_wh   bigint check (energy_wh >= 0),
  power_w     int,
  soc         smallint check (soc between 0 and 100),
  voltage_v   numeric(6,1),
  current_a   numeric(6,1),
  temp_c      numeric(5,1),
  raw         jsonb not null default '{}'::jsonb,
  primary key (session_id, taken_at)                    -- console: by session and time
) partition by range (taken_at);
comment on table meter_values is 'Raw evidence from the charger, append-only and monthly-partitioned. Every money figure traces back to these rows.';

-- Monthly partitions. Cron creates a quarter ahead in production; these cover
-- the seeded period and the rest of 2026.
create table meter_values_2026_08 partition of meter_values
  for values from ('2026-08-01 00:00+00') to ('2026-09-01 00:00+00');
create table meter_values_2026_09 partition of meter_values
  for values from ('2026-09-01 00:00+00') to ('2026-10-01 00:00+00');
create table meter_values_2026_10 partition of meter_values
  for values from ('2026-10-01 00:00+00') to ('2026-11-01 00:00+00');
create table meter_values_2026_11 partition of meter_values
  for values from ('2026-11-01 00:00+00') to ('2026-12-01 00:00+00');
create table meter_values_2026_12 partition of meter_values
  for values from ('2026-12-01 00:00+00') to ('2027-01-01 00:00+00');
create table meter_values_2027_01 partition of meter_values
  for values from ('2027-01-01 00:00+00') to ('2027-02-01 00:00+00');

-- A register that falls is a bug in the charger or a replayed message, and
-- either way it must never reach a bill.
create function meter_values_monotonic() returns trigger
language plpgsql as $$
declare v_prev bigint;
begin
  if new.energy_wh is null then return new; end if;
  select max(energy_wh) into v_prev
    from meter_values
   where session_id = new.session_id and taken_at < new.taken_at;
  if v_prev is not null and new.energy_wh < v_prev then
    raise exception 'meter register went backwards on session %: % Wh after % Wh',
      new.session_id, new.energy_wh, v_prev;
  end if;
  return new;
end $$;

create trigger t_meter_values_monotonic before insert on meter_values
  for each row execute function meter_values_monotonic();

-- ══════════════════════ money: computed, never typed ════════════════════════

create table session_charges (
  session_id        uuid primary key references sessions(id),
  tariff_id         uuid not null references tariffs(id),
  energy_kwh        numeric(10,3) not null check (energy_kwh >= 0),
  energy_amount     numeric(12,2) not null check (energy_amount >= 0),
  session_fee       numeric(12,2) not null check (session_fee >= 0),
  idle_min          int not null default 0 check (idle_min >= 0),       -- billed: evidenced
  idle_accrued_min  int not null default 0 check (idle_accrued_min >= 0), -- shown: the clock
  idle_amount       numeric(12,2) not null default 0 check (idle_amount >= 0),
  total             numeric(12,2) not null,
  host_share_rate   numeric(5,4) not null default 0,
  host_share_amount numeric(12,2) not null default 0,
  currency          char(3) not null default 'GHS' check (currency = 'GHS'),
  computed_at       timestamptz not null default now(),
  -- the arithmetic cannot drift, because the database will not let it
  constraint total_adds_up
    check (total = round(energy_amount + session_fee + idle_amount, 2)),
  -- we never bill idle the meter cannot evidence
  constraint idle_is_evidenced check (idle_min <= idle_accrued_min)
);
comment on table session_charges is 'The charge lines of one closed session, generated at close from measured energy and the tariff in force at start. Never typed, never recomputed.';

-- The one place a price is turned into money. Called by the close trigger; the
-- application has no other way in.
create function compute_session_charges(p_session uuid) returns void
language plpgsql as $$
declare
  s record;
  t record;
  v_host_rate numeric(5,4);
  v_kwh       numeric(10,3);
  v_energy    numeric(12,2);
  v_idle_min  int;
  v_accrued   int;
  v_idle      numeric(12,2);
begin
  select * into s from sessions where id = p_session;
  if not found then raise exception 'no such session %', p_session; end if;
  if s.state <> 'closed' then
    raise exception 'session % is % — charges are computed at close only', p_session, s.state;
  end if;

  select * into t from tariffs where id = s.tariff_id;
  select coalesce(host_share, 0) into v_host_rate from sites where id = s.site_id;

  v_kwh      := round(s.energy_wh / 1000.0, 3);
  v_energy   := round(v_kwh * t.energy_per_kwh, 2);
  v_idle_min := floor(s.idle_seconds / 60.0);
  v_accrued  := floor(s.idle_accrued_seconds / 60.0);
  v_idle     := round(v_idle_min * t.idle_per_min, 2);
  if t.idle_cap is not null then
    v_idle := least(v_idle, t.idle_cap);
  end if;

  insert into session_charges (
    session_id, tariff_id, energy_kwh, energy_amount, session_fee,
    idle_min, idle_accrued_min, idle_amount, total,
    host_share_rate, host_share_amount)
  values (
    s.id, t.id, v_kwh, v_energy, t.session_fee,
    v_idle_min, v_accrued, v_idle,
    round(v_energy + t.session_fee + v_idle, 2),
    v_host_rate, round(v_energy * v_host_rate, 2))
  on conflict (session_id) do nothing;   -- a close is idempotent; money is frozen
end $$;

create function sessions_close_charges() returns trigger
language plpgsql as $$
begin
  if new.state = 'closed' then
    perform compute_session_charges(new.id);
  end if;
  return null;
end $$;

create trigger t_sessions_close after insert or update of state on sessions
  for each row when (new.state = 'closed') execute function sessions_close_charges();

-- ══════════════════════════ the wallet ledger ═══════════════════════════════

create table wallet_movements (
  id            bigserial primary key,
  wallet_id     uuid not null references wallets(id),
  occurred_at   timestamptz not null default now(),
  kind          movement_kind not null,
  amount_in     numeric(12,2) not null default 0 check (amount_in  >= 0),
  amount_out    numeric(12,2) not null default 0 check (amount_out >= 0),
  balance_after numeric(12,2) not null,          -- set by trigger, never by a caller
  session_id    uuid references sessions(id),
  staff_id      uuid references staff(id),
  memo          text,
  check ((amount_in > 0) <> (amount_out > 0)),   -- exactly one direction, never zero
  -- a credit with no cause is how money leaves a business
  check (kind <> 'credit' or session_id is not null or staff_id is not null),
  check (kind <> 'charge' or session_id is not null)
);
comment on table wallet_movements is 'Append-only wallet ledger. The balance is the running sum of these rows; nothing else may move money.';

create index wallet_movements_wallet_idx on wallet_movements (wallet_id, occurred_at desc);
create index wallet_movements_session_idx on wallet_movements (session_id);

-- The running balance is computed here, so no caller can type one, and a
-- backdated insert is refused because it would silently invalidate every
-- balance_after after it.
create function wallet_movements_fill() returns trigger
language plpgsql as $$
declare
  v_balance numeric(12,2);
  v_last    timestamptz;
  v_floor   numeric(12,2);
begin
  select w.balance, w.overdraft_floor into v_balance, v_floor
    from wallets w where w.id = new.wallet_id for update;
  if not found then raise exception 'no such wallet %', new.wallet_id; end if;

  select max(occurred_at) into v_last
    from wallet_movements where wallet_id = new.wallet_id;
  if v_last is not null and new.occurred_at < v_last then
    raise exception 'wallet % : a movement cannot be backdated before % ', new.wallet_id, v_last;
  end if;

  new.balance_after := round(v_balance + new.amount_in - new.amount_out, 2);
  if new.balance_after < -v_floor then
    raise exception 'wallet % would fall to GHS % , below its floor of GHS %',
      new.wallet_id, new.balance_after, v_floor;
  end if;
  return new;
end $$;

create trigger t_wallet_movements_fill before insert on wallet_movements
  for each row execute function wallet_movements_fill();

create function wallet_movements_apply() returns trigger
language plpgsql as $$
begin
  update wallets
     set balance = new.balance_after, updated_at = now()
   where id = new.wallet_id;
  return null;
end $$;

create trigger t_wallet_movements_apply after insert on wallet_movements
  for each row execute function wallet_movements_apply();

-- ══════════════════════════ telemetry and faults ════════════════════════════

create table connector_state (
  connector_id uuid primary key references connectors(id),
  op_state     connector_op_state not null,
  error_code   text,                     -- vendor code, verbatim
  power_w      int check (power_w >= 0),
  as_at        timestamptz not null,     -- charger clock, offset-corrected
  received_at  timestamptz not null default now(),
  session_id   uuid references sessions(id)
);
comment on table connector_state is 'The latest OCPP status of one bay — the only high-frequency upsert, and the only table in the Realtime publication.';

create table faults (
  id            uuid primary key default gen_random_uuid(),
  reference     text not null unique,            -- F-241
  severity      fault_severity not null,
  summary       text not null,                   -- one sentence of plain English
  site_id       uuid references sites(id),
  charger_id    uuid references chargers(id),
  connector_ids uuid[] not null default '{}',    -- a site outage is ONE row, many bays
  session_id    uuid references sessions(id),
  vendor_code   text,                            -- verbatim, never translated away
  inference     text,                            -- 'that pattern is a site power cut'
  since         timestamptz not null,
  state         fault_state not null default 'open',
  acked_by      uuid references staff(id),
  acked_at      timestamptz,
  cleared_at    timestamptz,
  cleared_by    text,                            -- 'charger', or a staff name
  close_note    text,
  check ((acked_by is null) = (acked_at is null)),
  check (state <> 'ack' or acked_by is not null),
  check (state not in ('cleared','closed') or cleared_at is not null),
  check (state <> 'closed' or close_note is not null or cleared_by = 'charger')
);
comment on table faults is 'One thing that is broken, in plain English, with the vendor code kept verbatim. A whole site going dark is one row, not five.';

create index faults_open_severity_idx on faults (severity, since desc)
  where state in ('open','ack');                 -- console: open faults by severity
create index faults_site_idx on faults (site_id, since desc);

-- ═══════════════════════════════ audit log ══════════════════════════════════

create table audit_log (
  id           bigserial primary key,
  at           timestamptz not null default now(),
  actor_staff  uuid references staff(id),
  actor_label  text not null,        -- 'Kofi Asante' | 'system' | 'gateway'
  role_at_time staff_role,
  action       text not null,        -- 'credential.generate', 'money.day_close', …
  target       text not null,        -- 'SPR-ACC-U04', 'F-241', '13 Sep · MTN MoMo'
  before       jsonb,
  after        jsonb,
  source_ip    inet,
  user_agent   text,
  reference    text
);
comment on table audit_log is 'Who did what to which thing, append-only and never editable by any role. A wrong row is corrected by a new row.';

create index audit_log_target_idx on audit_log (target);
create index audit_log_at_idx     on audit_log (at desc);

-- ══════════════════════════ append-only, enforced ═══════════════════════════

create function deny_mutation() returns trigger
language plpgsql as $$
begin
  raise exception '% is append-only: correct it with a new row', tg_table_name;
end $$;

create trigger t_audit_immutable before update or delete on audit_log
  for each statement execute function deny_mutation();
create trigger t_wallet_movements_immutable before update or delete on wallet_movements
  for each statement execute function deny_mutation();
create trigger t_meter_values_immutable before update or delete on meter_values
  for each statement execute function deny_mutation();

-- ═════════════════════════════════ views ════════════════════════════════════

-- Occupancy, derived from open sessions. There is no `free` column to disagree
-- with it (BUILD-PLAN §2.1 rule 3, closing ADMIN-UX §F.2).
create view v_connector_state as
select c.id as connector_id, c.site_id, c.bay_id, c.bay_no, c.standard, c.rated_kw,
       case
         when c.retired_at is not null     then 'retired'
         when not c.published              then 'unpublished'
         when cs.op_state = 'Faulted'      then 'faulted'
         when s.id is not null             then 'in_use'
         when cs.op_state = 'Unavailable'  then 'closed'
         when cs.op_state is null          then 'offline'
         else 'free'
       end as public_state,
       s.id as session_id, cs.power_w, cs.as_at
from connectors c
join chargers ch              on ch.id = c.charger_id
left join connector_state cs  on cs.connector_id = c.id
left join sessions s          on s.connector_id = c.id
                             and s.state in ('starting','charging','suspended','finishing');

create view v_site_availability as
select c.site_id,
       count(*) filter (where v.public_state = 'free')   as free,
       count(*) filter (where v.public_state = 'in_use') as in_use,
       count(*) filter (where v.public_state in ('offline','faulted','closed')) as unavailable,
       count(*)                                          as total,
       round(coalesce(sum(v.power_w), 0) / 1000.0, 1)    as kw_now
from v_connector_state v
join connectors c on c.id = v.connector_id
where c.retired_at is null
group by c.site_id;

-- The proof that a balance is a cache and not a claim (ADMIN-UX B7).
create view v_wallet_reconstructed as
select wallet_id,
       round(sum(amount_in) - sum(amount_out), 2) as reconstructed,
       count(*)                                   as movements,
       max(occurred_at)                           as last_movement
from wallet_movements
group by wallet_id;

create view v_wallet_proof as
select w.id as wallet_id, w.driver_id, w.balance,
       coalesce(r.reconstructed, 0)             as reconstructed,
       w.balance - coalesce(r.reconstructed, 0) as drift,
       r.movements, r.last_movement
from wallets w
left join v_wallet_reconstructed r on r.wallet_id = w.id;

-- session_charges holds one row of components; this is that row as lines, so
-- "the total equals the sum of its lines" can be asserted and shown as a receipt.
create view v_session_charge_lines as
select session_id, 1 as line_no, 'energy'      as kind,
       energy_kwh as quantity, 'kWh' as unit, energy_amount as amount
from session_charges
union all
select session_id, 2, 'session_fee', 1, 'charge', session_fee from session_charges
union all
select session_id, 3, 'idle', idle_min, 'min', idle_amount
from session_charges where idle_amount > 0;

create view v_driver_month as
select s.driver_id,
       date_trunc('month', s.started_at) as month,
       count(*)                          as sessions,
       round(sum(sc.energy_kwh), 1)      as kwh,
       sum(sc.total)                     as amount,
       round(sum(sc.idle_amount), 2)     as idle_amount
from sessions s
join session_charges sc on sc.session_id = s.id
where s.state = 'closed' and not s.is_test
group by 1, 2;
