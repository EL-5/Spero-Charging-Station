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

## The grant surface

Supabase ships `ALTER DEFAULT PRIVILEGES` granting every new object in `public`
to `anon` and `authenticated`. A plain PostgreSQL cluster does not. So
`0002_rls.sql` saying of `v_connector_state` "granted to nobody: it is the
engine, not a door" was true locally and **false on the real project** — that
view is a definer-rights view that reaches past RLS on purpose, and it was
readable by anyone holding the publishable key, bay state and session id
included.

`0005_grants.sql` is the fix, and section E of `verify.sql` is the check that
would have caught it on day one. **A grant surface is a property of the
platform, not of the schema, and has to be asserted where the schema runs.**

`add_meter_partition(date)` is now the only supported way to add a month of
`meter_values`: it creates the partition, enables RLS and revokes the grant in
one step, because one created by hand picks the default privileges up again.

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

## The write path

`0002_rls.sql` grants staff no INSERT, UPDATE or DELETE anywhere. Every change a
person makes goes through one of the functions in `0003_functions.sql`, which run
as their owner, resolve the caller from `auth.uid()` rather than from an
argument, read their money limit from the `roles` table, and write their own
audit row in the same transaction:

| function | who | limit |
|---|---|---|
| `credit_wallet(driver, amount, memo)` | operator, operations, finance, owner | GHS 50 / 500 / unlimited, from `roles.credit_limit` |
| `refund_session(session, amount, memo)` | same | same, and never more than the charge cost, never twice |
| `close_session_manually(session, reason)` | operations, owner | billed at the last meter reading, marked reconstructed |
| `authorise_charge(id_tag, bay_id)` | `service_role` only | answers the gateway: Accepted / Blocked / Invalid / Expired |

The balance a driver needs to start is derived from the price, not typed:
session fee plus five kWh at the tariff in force — GHS 29.50 at the Standard
price.

    psql -d spero -f scripts/verify_functions.sql     # section D

Section D becomes each role and checks what §7 actually allows: an operator may
credit GHS 50 and not GHS 50.01, a technician may not move money at all, a
GHS 200 refund on a GHS 138.40 charge is refused, two refunds may not overpay
one charge, and a hand-ended charge bills 18.0 kWh at GHS 101.00 from the last
reading. It also asserts that Operations can move money but cannot read its own
`money.*` audit row, while finance can — which is `audit_read` doing its job.

## Charging

Three Edge Functions, in `supabase/functions/`:

| | |
|---|---|
| `start-charge` | authorises, checks the bay is free, sends RemoteStartTransaction |
| `stop-charge` | sends RemoteStopTransaction for the caller's own open charge |
| ~~`sync-steve`~~ | **superseded** — it pulled, and the gateway cannot be reached inbound |

None of them creates or closes a session. The charger does that, with
StartTransaction and StopTransaction, and the close trigger prices it. A session
written optimistically from an Edge Function would leave a phantom charge on
every refused start, and the `sessions` EXCLUDE constraint would then refuse the
real one.

They speak to a four-route contract (`_shared/gateway.ts`), not to SteVe. Until
a gateway answers, they say *"Charging is not connected yet"* rather than
failing obscurely.

## Two databases, and how they are kept honest

SteVe keeps its own MariaDB; this Postgres is the system of record. They can
disagree, and the first answer to that was `sync-steve`: an Edge Function that
calls the gateway and asks what it knows. **That can never run.** The gateway
sits on a forecourt network behind NAT with no inbound route from Supabase — in
this setup and in production. A reconciliation pass that cannot run is not a
safeguard, it is a note saying somebody should write one.

So reconciliation pushes, from the only component that can see both databases:

| | |
|---|---|
| `shim_session_upsert()` | the gateway reports one charge. It **never prices** — a closed session is written with the gateway's own meter readings and `0001`'s close trigger computes the money from the tariff in force at start. A charge it cannot place is reported as a disagreement, never forced. |
| `shim_heartbeat()` | one row, `gateway_status`, kept current by the shim |
| `v_gateway_health` | `current` / `late` / `silent`, with the disagreement count |

A gateway that stopped talking looks exactly like a quiet forecourt — every bay
reads as it did when the gateway died — which is why silence is a state the view
names rather than something you notice eventually.

**A non-zero disagreement count is an incident, not a statistic.**

## The gateway

`steve/shim/` is that gateway, and it sits **in front** of SteVe: the chargers
connect to it, it relays every frame to SteVe unchanged and mirrors the status
reports to Supabase on the way past, through `shim_bay_state()` in migration
0004. SteVe terminates the WebSocket itself and can push nothing, so this is the
only way a bay's state is current without polling for it — and it is where the
estate's per-charge-point TLS terminates.

    cd steve/shim
    python3 selftest.py     # 8 checks against a fake SteVe
    python3 relaytest.py    # 8 checks: a real charge through the relay

Both pass. Neither has met the real SteVe. `steve/README.md` has the routes,
what was verified about SteVe, what was not, and how the shim handles the
"was not" rather than guessing.

**Not yet type-checked.** Deno is not installed in the environment these were
written in, so the three functions have never been compiled. Run
`deno check supabase/functions/**/*.ts` before deploying them.

## Faults

`simulator/faults.py` sends the six things that actually go wrong, as real
OCPP 1.6J traffic, against the mock central system or against SteVe:

    python3 simulator/mock_csms.py --port 9000 &
    python3 simulator/faults.py --list
    python3 simulator/faults.py --scenario site-outage

`cable-lock`, `overheat`, `no-draw`, `site-outage`, `firmware-behind`,
`ground-fault`. Two of them carry no vendor error code at all — a bay reporting
Charging at 0 W, and a whole site that has simply stopped answering — because
those are the ones the control centre has to infer rather than be told. All six
were run against `mock_csms.py` and behave as described.
