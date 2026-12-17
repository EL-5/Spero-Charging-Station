# The OCPP gateway

Ten BESCORE units speak OCPP 1.6J. Something has to hold those WebSocket
connections, answer their messages, and let us tell a charger to start. For
phase 1 that something is **SteVe**, with a small shim in front of it.

## Why SteVe at all, and for how long

The vendor's technical team put the position plainly: *"Our EV chargers support
any OCPP platform. Our other customers use their own OCPP platforms or rent
other public OCPP platform to control our EV chargers through OCPP. You should
make your own OCPP platform according to your requests."* So there is no vendor
cloud to integrate with and no vendor API — there is OCPP 1.6J and nothing else.

SteVe is a working 1.6J central system under GPL-3.0 that can be running this
week. It is not the end state. It is a Java application with its own MariaDB and
its own idea of the world, and the system of record is Supabase, so every day it
runs is a day two databases can disagree. It earns its place by letting the
chargers be commissioned and charged on while the real gateway is written.

**Phase 2 replaces it.** The Edge Functions already code against a four-route
contract rather than against SteVe, so that swap touches the shim and nothing
else.

## What was verified, and what was not

Everything in `docker-compose.yml` was read off the SteVe project rather than
assumed. Recorded here because the next person should know which is which.

Verified from the project's README and its OpenAPI export:

| | |
|---|---|
| Requirements | JDK 25 or newer, Maven, **MySQL or MariaDB** — not PostgreSQL |
| OCPP versions | 1.2S, 1.2J, 1.5S, 1.5J, 1.6S, 1.6J, including the 1.6 security extensions |
| OCPP 2.0.1 | **not listed** — the estate is 1.6J, so this costs us nothing |
| Official image | there is none; the documented route is building from the repo |
| Web interface | `http://<host>:8180/steve/manager` with the default compose config |
| Charge point endpoint | `ws://<host>:<port>/steve/websocket/CentralSystemService` |
| REST API | exists: `POST /api/v1/operations/RemoteStartTransaction`, `.../RemoteStopTransaction`, `GET /api/v1/statistics/status`, `GET /api/v1/transactions` |
| REST auth | HTTP basic (`"security": [{"basicAuth": []}]`) |
| Time zone | SteVe's database must share SteVe's time zone; UTC is its default |

### Settled against a running steve-3.15.0, 17 Dec 2026

All three unknowns are now answered by the thing itself rather than by its
documentation.

**Base path: `/steve/api/v1/...`.** `/api/v1/statistics/connected` answers 404;
`/steve/api/v1/statistics/connected` answers. `context.path = steve` is why.

**Authentication: HTTP Basic, web username + the `webapi.value` secret.** Three
sources said three different things, and only the source code was right:

| Source | Claim |
|---|---|
| `api-docs.json` | `basicAuth` |
| `application-docker.properties` | an API-key header pair, *"both must be set for Web APIs to be enabled"* |
| **`SecurityConfiguration.java`** | `apiKeyFilterChain` installs a `BasicAuthenticationFilter`; `ApiAuthenticationManager` looks the username up in `web_user` and BCrypt-matches a **separate `api_password` column** |

`webapi.key` appears in no Java source in 3.15.0 — the header mechanism is
vestigial. The UI password and the API password are different hashes in the same
row, so the UI credential gets a 401 on the API and the API credential will not
log you into the UI.

**`Transaction` field names**, from a real charge rather than a schema:

```
id  chargeBoxId  chargeBoxPk  connectorId  ocppIdTag  ocppTagPk
startTimestamp  startValue  stopTimestamp  stopValue  stopReason
stopEventActor  userId
```

`startValue` and `stopValue` come back as **strings** (`'0'`, `'500'`), not
numbers. Every candidate `pick()` was written to accept turned out to be the
right one, so the shim normalised a real transaction without a single change —
which is the whole argument for having written it defensively.

**Registering a charge point has no API.** The REST surface is operations,
`ocppTags`, `statistics` and `transactions` only. Charge points go in through
the web UI or straight into `charge_box`, which is what the estate seeding in
this README does.

## The shim

**It sits in front of SteVe, not beside it.** That is a correction to the first
design, and it matters. The Edge Functions were written assuming something would
push every OCPP message to Supabase as it arrived — but SteVe terminates the
WebSocket itself and has no outbound notification of any kind, so a component
beside it can only poll, which is what `sync-steve` already does. The chargers
therefore connect to the shim, which relays each frame to SteVe unchanged and
mirrors the status reports on the way past.

```
   charger ──ws──▶ shim ──ws──▶ SteVe
                      │
                      └──https──▶ Supabase        (mirror: shim_bay_state)

   Edge Function ──https──▶ shim ──https──▶ SteVe REST
```

Being in front is also where the estate's TLS terminates. The chargers use OCPP
security profile 2 — TLS plus HTTP basic per charge point — and a unit
presenting the wrong credential is turned away before SteVe sees it. That is
what `chargers.security_profile` is for.

### The four routes

| Route | Maps to | Used by |
|---|---|---|
| `POST /remote-start` | `POST /api/v1/operations/RemoteStartTransaction` | `start-charge` |
| `POST /remote-stop` | `POST /api/v1/operations/RemoteStopTransaction` | `stop-charge` |
| `GET /connector-status?since=` | `GET /api/v1/statistics/status` | `sync-steve` |
| `GET /transactions?since=` | `GET /api/v1/transactions` | `sync-steve` |

Plus `GET /health`, which reports which base path SteVe answered on and how the
mirror queue is doing. Callers present `Authorization: Bearer $OCPP_GATEWAY_TOKEN`.

### Reconciliation pushes, because the pull could never run

The first answer to "two databases can disagree" was `sync-steve`, an Edge
Function that calls the gateway and asks what it knows. **It can never run.**
This gateway sits on a forecourt network behind NAT with no inbound route from
Supabase, and it will be the same in production.

So the shim reconciles, every 60 seconds, looking back 15 minutes — a generous
overlap that costs almost nothing and closes a quarter-hour outage without
anyone intervening. It reads SteVe's transactions, calls `shim_session_upsert()`
for each, and then `shim_heartbeat()`, so `v_gateway_health` answers *is the
gateway talking to us and did it find anything it could not place* as a query
rather than a log file.

`POST /reconcile` forces a pass. `/health` carries the last report.

Proved on 17 Dec 2026: the charge SteVe had recorded existed only in MariaDB,
and the first pass created `SPR-R1` on `SPR-ACC-05` — closed, 0.5 kWh,
**GHS 4.75**, computed by the close trigger and not by the gateway. A second
pass found nothing to do.

### What it mirrors, and what it deliberately does not

Only `StatusNotification`, through `shim_bay_state()` (migration 0004), which
takes a charge box id and a connector number and will not move a bay backwards
in time or invent one that is not in the estate.

Sessions are **not** mirrored. SteVe assigns the transaction ids, and mirroring
a StartTransaction from here would race it; `sync-steve` brings charges over
once SteVe has settled them. The mirror also never blocks the relay — frames go
onto a bounded queue, and if Supabase is unreachable the queue drops the oldest
and says so, because a charger must not wait on our database. The gap is exactly
what `sync-steve` exists to close.

### The two unverified things, handled rather than guessed

- **Base path.** `discover_base()` asks `/api/v1` and `/steve/api/v1` once and
  keeps whichever answers with anything other than a 404. `/health` reports which.
- **Transaction field names.** Every read goes through `pick()`, which accepts
  the plausible candidates and, when none is present, raises naming **the keys
  SteVe actually sent**. A wrong guess becomes a one-line fix instead of a
  column of nulls that surfaces as a wrong receipt.

### Tested

```bash
cd steve/shim
python3 selftest.py     # 8 checks against a fake SteVe
python3 relaytest.py    # 8 checks: a real charge through the relay
```

`selftest.py` stands up a fake SteVe that answers 404 at `/api/v1` and 200 at
`/steve/api/v1`, so discovery has to fall through rather than guess; serves one
page of transactions under the expected names and one under names nobody
expected, so the loud failure is proven as well as the happy path; and checks
that the bearer token is actually required.

`relaytest.py` runs `charge_point.py` through the shim into `mock_csms.py` with
a fake Supabase catching the mirror, and asserts that the transaction id comes
back, that an inbound RemoteStartTransaction crosses the other way, that the
register stops exactly on target so no reading was lost or duplicated, and that
connector 0 and the sessions were not mirrored.

Both suites pass, and on 17 Dec 2026 the shim met the real SteVe for the first
time and a full charge went through it:

```
charge_point.py → shim → SteVe
  Authorize(SPRD0001)              → Accepted
  StartTransaction                 → transactionId 1 from SteVe
  StatusNotification Charging      → mirrored to connector_state
  MeterValues 500 Wh               → relayed
  StopTransaction meterStop 500    → Accepted
  Finishing → Available            → mirrored
  mirror: 11 written, 0 dropped
```

and the two bays behind that charge point — `SPR-ACC-05` and `SPR-ACC-06` —
appeared in Supabase's `connector_state` with the charge's own timestamps.
`/health` reported the base path it discovered and that its credential was
accepted.

## Running it

```bash
cd steve
cp .env.example .env          # then edit it; every value is required
docker compose up -d --build  # the first build compiles SteVe, so allow time
docker compose logs -f steve
```

`application-docker.properties` is the file SteVe reads in a container — **not**
`application-prod.properties`. At minimum it sets the database password, which
must match `STEVE_DB_PASSWORD`, and the web credentials, which must be changed
from the defaults before anything is reachable from outside this machine.

Then, in the web interface at `http://<host>:8180/steve/manager`, add each
charge point under **Data Management → Charge Points → Add** using its OCPP
identity exactly as the estate holds it — `SPR-ACC-U01` through `SPR-TEM-U01`.
A charge point SteVe does not know is refused at BootNotification, which is the
behaviour we want: nothing charges on this estate by accident.

Point a unit at **the shim**, not at SteVe:

```
ws://<host>:8081/SPR-ACC-U01
```

SteVe's own OCPP endpoint is not published outside the compose network, and its
web interface is bound to the loopback. A charge point that reached SteVe
directly would bypass the mirror and the per-charge-point TLS, which is the
whole reason the shim is in front.

## Proving it without hardware

The two simulators in `simulator/` speak real OCPP 1.6J and do not care whether
they are talking to our mock central system or to SteVe.

```bash
# a full charge: 24.8 kWh, which the Standard tariff bills at exactly GHS 138.40
python3 ../simulator/charge_point.py \
  --url ws://127.0.0.1:8081 \
  --cp-id SPR-ACC-U03 --target-kwh 24.8

# the six things that go wrong
python3 ../simulator/faults.py --list
python3 ../simulator/faults.py \
  --url ws://127.0.0.1:8081 \
  --scenario site-outage
```

`site-outage` is the one worth running first: two units at one site stop
answering 40 seconds apart and send nothing at all. The control centre should
raise **one** critical fault naming both bays, not one per bay. If it raises
two, the fault rules are wrong, and that is far cheaper to learn from a
simulator than from a technician driving to Tema.

## Security, before this is reachable from anywhere

SteVe's defaults are for a laptop, not a forecourt.

- Change the web credentials in `application-docker.properties`. The default
  pair is public knowledge.
- Do not expose 8180 to the internet. The chargers reach it over the site
  network or a VPN; the shim reaches it inside the compose network.
- The chargers use OCPP security profile 2, which means TLS and HTTP basic auth
  per charge point. That is terminated at a reverse proxy in front of SteVe, and
  it is the reason `chargers.security_profile` exists in the schema.
- One certificate note from the Open Charge Alliance registry, which matters
  when that proxy is configured: the BESCORE family's certified cipher suites
  are **RSA key exchange only** — `TLS_RSA_WITH_AES_128_GCM_SHA256` and
  `TLS_RSA_WITH_AES_256_GCM_SHA384`. A modern TLS default refuses those, so a
  proxy left on its defaults will turn every charger away and log almost
  nothing useful about why.
