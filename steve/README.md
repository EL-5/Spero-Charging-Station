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

**Not verified, and the shim is where it gets settled against a running
instance:**

- Whether the REST routes answer at `/api/v1/...` or `/steve/api/v1/...`. The
  spec declares `servers: [{"url": "/"}]` while the UI lives under `/steve/`.
- The field names in SteVe's `Transaction` schema. The part of `api-docs.json`
  holding it could not be read, so **do not** assume `transactionId`,
  `meterStart` or `idTag` until a live response has been looked at.
- Whether the released `steve-3.15.0` ships the same API as the master snapshot
  the spec was exported from.

Pin the tag, bring it up, read one real response, then write the shim against
what it actually says. Guessing those three things into the compose file would
have looked tidier and been worse.

## The shim

Four routes, in our vocabulary, plus a push. The Edge Functions know only these.

| Route | Maps to | Used by |
|---|---|---|
| `POST /remote-start` | `POST /api/v1/operations/RemoteStartTransaction` | `start-charge` |
| `POST /remote-stop` | `POST /api/v1/operations/RemoteStopTransaction` | `stop-charge` |
| `GET /connector-status?since=` | `GET /api/v1/statistics/status` | `sync-steve` |
| `GET /transactions?since=` | `GET /api/v1/transactions` | `sync-steve` |

It answers `{ "status": "Accepted" | "Rejected", "reason": "..." }` on the two
commands, and `{ "rows": [...] }` on the two reads, with the field names in
`supabase/functions/_shared/gateway.ts`. Callers present
`Authorization: Bearer $OCPP_GATEWAY_TOKEN`.

Three things it exists to do:

1. **Hold the credential.** SteVe's REST API authenticates as its admin account.
   That credential administers the whole OCPP server; it belongs on one host
   inside the compose network, not in an Edge Function.
2. **Push, not poll.** The shim forwards every OCPP message to Supabase as it
   arrives, so a bay's state is current within a second or two. `sync-steve` is
   only the backstop for when that stops happening.
3. **Translate.** `chargeBoxId` becomes `charge_point`, a `statusTimestamp`
   becomes `as_at`, and SteVe's names stay behind the door.

It is **not written yet**. Until it answers, `start-charge` and `stop-charge`
return *"Charging is not connected yet. The OCPP gateway has no address
configured."* and `sync-steve` returns 503. That is the honest state of phase 1,
and it is deliberate that the app says so rather than failing obscurely.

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

Point a unit at:

```
ws://<host>:8180/steve/websocket/CentralSystemService/SPR-ACC-U01
```

## Proving it without hardware

The two simulators in `simulator/` speak real OCPP 1.6J and do not care whether
they are talking to our mock central system or to SteVe.

```bash
# a full charge: 24.8 kWh, which the Standard tariff bills at exactly GHS 138.40
python3 ../simulator/charge_point.py \
  --url ws://127.0.0.1:8180/steve/websocket/CentralSystemService \
  --cp-id SPR-ACC-U03 --target-kwh 24.8

# the six things that go wrong
python3 ../simulator/faults.py --list
python3 ../simulator/faults.py \
  --url ws://127.0.0.1:8180/steve/websocket/CentralSystemService \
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
