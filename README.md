# SPERO Charge — backend

The database, the OCPP simulator and the Edge Functions behind **SPERO Charge**
(the driver app) and **SPERO Control** (the operator console), for Spero Energy
Resources Limited in Accra. Built by Verve Energy Resources Ltd.

The fleet is ten **BESCORE** floor-standing DC units, two CCS2 guns each:
three `BSC-S24BCC` at 240 kW and seven `BSC-S18BCC` at 180 kW, firmware
**V1.0.6**, **OCPP 1.6J**. A gun does 250 A continuous (400 A boost) over
150–1000 V, and the two guns on a unit share one power pool — so a 400 V car
draws about 100 kW, not the nameplate.

## What is here

```
supabase/migrations/0001_core.sql   20 tables, 13 views — the schema
supabase/migrations/0002_rls.sql    34 policies — the six roles
supabase/seed.sql                   the real fleet and September's sessions
scripts/verify.sql                  asserts the seed's own arithmetic
scripts/local_stubs.sql             what Supabase provides and plain Postgres does not
simulator/mock_csms.py              a minimal OCPP 1.6J central system
simulator/charge_point.py           a charge point that behaves like a BSC-S18BCC
```

## Run it locally

Everything below runs with no cloud account, no Docker and no SteVe.

### 1 · The database

```bash
su postgres -c "psql -q -c 'drop database if exists spero_scratch' -c 'create database spero_scratch'"
for f in scripts/local_stubs.sql supabase/migrations/0001_core.sql \
         supabase/migrations/0002_rls.sql supabase/seed.sql scripts/verify.sql; do
  su postgres -c "psql -v ON_ERROR_STOP=1 -q -d spero_scratch -f $PWD/$f" || break
done
```

`verify.sql` is the point of this. It asserts, and raises if any of it is wrong:

- `24.8 kWh × 5.50 + 2.00 = GHS 138.40` — the 14 September session;
- September: 6 sessions, 184.0 kWh, **GHS 1,027.00**, of which GHS 3.00 is idle;
- the wallet rebuilt from its own movements, to **GHS 412.60**;
- 10 chargers, 20 connectors, 4 sites;
- every session's total equals the sum of its charge lines.

Change the tariff to 5.60 and run it again: it fails with
`24.8 kWh at GHS 5.50 is GHS 138.88, expected GHS 136.40` and exits non-zero.
A verifier that cannot fail is not a verifier.

### 2 · A simulated charge

```bash
pip install ocpp websockets --break-system-packages

python3 simulator/mock_csms.py --port 9000 --auto          # terminal 1
python3 simulator/charge_point.py \
    --url ws://127.0.0.1:9000/1.6 --cp-id SPR-ACC-U03 \
    --connector 1 --tag SPRD0001 --meter-interval 5        # terminal 2
```

The twelve-message script: BootNotification → StatusNotification → Heartbeat →
RemoteStartTransaction → Preparing → Authorize → StartTransaction → Charging →
MeterValues (energy, power, SoC) → RemoteStopTransaction → StopTransaction →
Finishing → Available. At 100 kW it takes about eight minutes of real time to
deliver 24.8 kWh; `--target-kwh 1` proves the path in twenty seconds.

### 3 · Break it on purpose

| Flag | What it proves |
|---|---|
| `--tag NOPE` | an unknown tag must be refused, and the app must say why |
| `--double-start` | a duplicate StartTransaction must not make a second session |
| cut the connection mid-charge | the session stays open and bills from the last reading |

The schema already refuses the second of these: two open sessions on one
connector violate an exclusion constraint. That is not a nicety — it is the
exact bug a charger causes when it reconnects with a transaction still open.

## A note on TLS, before any real charger connects

BESCORE's Open Charge Alliance certificate (`F01.OCA.0016.1183.CS`, OCPP 1.6,
firmware V1.0.6, 9 January 2026) passed Security Profile 2 and TLS with client
authentication — but the certified cipher suites are **RSA key exchange only**:

```
TLS_RSA_WITH_AES_128_GCM_SHA256
TLS_RSA_WITH_AES_256_GCM_SHA384
```

Node's modern defaults do not offer those. A sensibly hardened gateway will
refuse every charger, and the symptom is a silent handshake failure with
nothing useful in the log. Set the cipher list explicitly.

The certificate also names **`BSC-S12BCC` only**. Our two models appear in its
family table under a vendor declaration that states it "has not been
independently verified". Treat Security Profile 2 as evidenced, not proven,
until BESCORE confirm the shipping firmware.

## Still to come

Phase 5 (the SteVe bridge: `start-charge`, `stop-charge`, `sync-steve`),
phase 7 (MTN MoMo), and the production gateway that replaces SteVe. See the
build plan.

## Applying to a real Supabase project

`seed.sql` pins fourteen `auth.users` ids so `verify.sql` can become each person
with `SET LOCAL`. A real project's `auth.users` is empty until somebody signs up
or is invited, so those ids would break the foreign key. Generate the cloud
variant instead, which is the same seed with `staff.auth_uid` and
`drivers.auth_uid` left NULL:

    python3 scripts/make_cloud_seed.py      # writes supabase/seed_cloud.sql

Order on a real project — and do NOT apply `scripts/local_stubs.sql`, which
exists only to stand in for Supabase's own `auth` schema on a plain cluster:

    supabase/migrations/0001_core.sql
    supabase/migrations/0002_rls.sql
    supabase/seed_cloud.sql

Section A of `verify.sql` (the figures) and section B (the constraint probes)
run unchanged. Section C (row-level security) needs a signed-in identity, so
until real accounts exist it is run inside one transaction that creates the
fourteen `auth.users` rows, sets `auth_uid`, impersonates each role and is then
rolled back — nothing is kept.

### Applied to Spero Charge

Project `dokfpgixjmjytqikpzhj` (eu-central-1, Postgres 17), 17 Dec 2026:
0001, 0002 and `seed_cloud.sql` applied, section A and section B verified
against it. Section C needs the console sign-ins below.

## Console sign-ins

`staff.auth_uid` references `auth.users(id)`, which is empty on a fresh project,
so no role resolves until the six console accounts exist. Create them through
the Auth admin API, which is what Supabase intends, rather than inserting rows
into `auth.users` by hand — a hand-made row has no identity, cannot sign in, and
is quietly orphaned the moment the real person signs up:

    export SUPABASE_URL=https://<project-ref>.supabase.co
    export SUPABASE_SERVICE_ROLE_KEY=<the service_role secret>

    python3 scripts/create_staff_users.py          # prints the plan, writes nothing
    python3 scripts/create_staff_users.py --yes    # creates and links

The phone number is the match, so a staff member who later signs in with that
number lands on the account the script made. It is safe to run twice and it
creates no driver accounts: drivers sign themselves up in the app, and the eight
in the seed are prototype personas.

Section C of `verify.sql` now reads each role's uid from the database instead of
hard-coding one, so it runs unchanged locally and against a real project. If a
role has no `auth_uid` yet, its block fails with that reason and psql exits 3.
