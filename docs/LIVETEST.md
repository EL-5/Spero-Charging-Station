# A charge, start to finish, with the app in your hand

This is the runbook for watching SPERO work: you tap **Start** in the app, a
charger answers, the gauge climbs as real meter readings arrive, you tap
**Stop**, and the database prices it. Nothing here is a mock of the app or a
mock of the database. The only simulated thing is the car and the cabinet —
and the simulator speaks the same OCPP 1.6J a BESCORE unit speaks, frame for
frame.

Five things run. Four of them on your Mac, one in your hand.

```
  iPhone (Expo Go)                     ┌─ 1  docker compose: SteVe + shim
        │ tap Start                    │
        ▼                              │
  2  dev-functions :9100 ──────────────┤   RemoteStartTransaction
        │                              │        │
        │ writes                       │        ▼
        ▼                              └─ 3  charge_point.py  (the car)
   Supabase (the real project)  ◀──── the shim mirrors every frame
        │
        └── realtime ──▶ the app's gauge
```

The Edge Functions run on your Mac rather than in Supabase's cloud for one
reason: the gateway is behind NAT, so a function in the cloud has no route to
it. That is the same asymmetry that made the shim push instead of pull. It
changes nothing about the functions — each is run exactly as written.

---

## Before you start

Everything below is already true in the project; this is the check, not the
setup.

| What | Value | Where it comes from |
|---|---|---|
| Driver | `+233 24 512 8842`, tag `SPRD0001` | signs in as `dev.driver@spero.test` |
| Wallet | GHS 274.20 | enough for about two full charges |
| Charge limit | 80% | the datum you will see on the gauge |
| Bay | `SPR-ACC-01`, 240 kW | charger `SPR-ACC-U01`, connector 1 |
| Tariff | GHS 5.50/kWh · GHS 2.00 session · GHS 0.50/min idle after 10 min | `tariffs`, Standard |
| Phone sees the functions at | `http://192.168.6.222:9100` | `app/.env` |

If your Mac's address on the Wi-Fi has changed, `EXPO_PUBLIC_FUNCTIONS_URL` in
`app/.env` has to change with it — the phone cannot reach `localhost`. Check it
with `ipconfig getifaddr en0`.

All eight Airport bays read **free** right now, and there is no open session.

---

## Terminal 1 — the gateway

```bash
cd ~/Dev/spero-backend/steve
docker compose --profile shim up -d
docker compose --profile shim ps
```

Both `spero-steve` and `spero-shim` should say `running`. SteVe compiles at
container start, not at image build, so the first `up` after a rebuild takes a
couple of minutes before port 8180 answers. Wait for it:

```bash
until curl -sf -o /dev/null http://127.0.0.1:8180/steve/manager/home; do sleep 5; done; echo "SteVe up"
```

The shim listens on two ports: **8081** is where chargers connect, **8181** is
the four routes the Edge Functions call.

## Terminal 2 — the Edge Functions, beside the gateway

```bash
cd ~/Dev/spero-backend
deno run -A scripts/dev-functions.ts --env supabase/.env.local
```

It prints a router on `:9100` and spawns `start-charge` on `:9101` and
`stop-charge` on `:9102`. Leave it running. If it complains about a missing
variable, the name it prints is the one to add to `supabase/.env.local` —
`OCPP_GATEWAY_URL` must be `http://127.0.0.1:8181`.

## Terminal 3 — the car

```bash
cd ~/Dev/spero-backend
python3 simulator/charge_point.py \
  --url ws://127.0.0.1:8081 \
  --cp-id SPR-ACC-U01 \
  --connector 1 \
  --tag SPRD0001 \
  --meter-start 1014730 \
  --soc-start 31 \
  --target-kwh 24.8 \
  --meter-interval 10 \
  --timeout 1800
```

Read those four choices:

- **No `--self-start`.** The simulator boots, reports the connector
  `Available`, and then *waits* for a `RemoteStartTransaction`. That is what
  makes this a test of your Start button rather than of the simulator's.
- **No `--stop-self`.** It charges until you stop it, or until it reaches
  24.8 kWh. Your Stop button is what ends it.
- **`--meter-interval 10`** is a reading every ten seconds — often enough to
  watch the gauge move, slow enough to be honest about how a real charger
  reports.
- **`--meter-start 1014730`** continues this cabinet's register from where the
  last session left it. A register that goes backwards is a fault.

You should see it boot, accept, and then sit quiet. The gun is now plugged in
and waiting, which is exactly the state a driver walks up to.

## Terminal 4 — watching the database

Optional, but it is where the truth lives. Open the SQL editor on the project
and keep this to hand; run it whenever you want to check the app against the
record rather than against itself.

```sql
select reference, state, meter_start_wh, last_meter_at,
       (select count(*) from meter_values m where m.session_id = s.id) as readings
from sessions s where ended_at is null;
```

## In your hand — the app

```bash
cd ~/Dev/spero-backend/app
npx expo start
```

Scan the QR in Expo Go. Sign in via the **dev sign-in** link at the bottom of
the sign-in screen.

---

## The run

**1 · Find the bay.** Home → Kotoka Airport Hub → `SPR-ACC-01`. It should read
*Free*, 240 kW, and the distance line should give kilometres and an estimate at
24 km/h. The orange **Start** actuator is the only orange thing on the screen.

**2 · Tap Start.** Three things happen in under five seconds:

- `start-charge` authorises the driver, checks the bay is free, and sends
  `RemoteStartTransaction` through the shim to SteVe to the simulator.
- Terminal 3 prints `RemoteStartTransaction accepted`, then
  `StartTransaction`, and SteVe answers with a transaction id it assigned.
- The shim mirrors the connector going `Charging`; the app, which is watching
  `connector_state` for exactly that, moves to the charging screen.

If the app sits on *Starting* for a minute, nothing reached the simulator —
check terminal 3 first, then terminal 2.

**3 · Watch it charge.** This is the part you asked to see. Every ten seconds a
`MeterValues` frame leaves the simulator, the shim pivots it into
`shim_meter_value`, Postgres inserts a row, and Supabase realtime wakes the
app. The gauge's fill and its head then **glide** to the new figure over 180ms
on the system's own easing curve, and stop there until the next frame. The
figures themselves — percent, kWh, GHS — change at once rather than counting
up, because a tabular figure mid-tween is a number the charger never reported.

Watch for, in order:

- the percentage climbing from 31 toward 72
- *Delivered* climbing in kWh, and the cedis figure tracking it at 5.50/kWh
- the narrow datum at **80%** sitting ahead of the fill — the limit, which the
  database now enforces: the reading that crosses it claims
  `sessions.stop_requested_at` and the gateway carries a
  `RemoteStopTransaction` to the charger
- the elapsed clock ticking every second between readings, because the clock is
  the one thing the app genuinely knows without asking

Then try the honest-failure case: in terminal 3, press `Ctrl-C` and wait. After
90 seconds with no reading the screen says so plainly rather than showing a
frozen figure as if it were current. Restart the simulator with the same
command and it recovers.

**4 · Tap Stop.** `stop-charge` sends `RemoteStopTransaction`; the simulator
answers `Accepted` and sends `StopTransaction` with its final register reading;
the close trigger prices the session **once**, from the tariff that was in
force when it started, and the receipt appears.

**5 · Check the money.** Two figures, one source: the running total you watched
and the receipt total are both produced by `price_session`, so they can only
differ by the final meter reading. For a full 24.8 kWh charge, the receipt must
read:

```
  energy    24.800 kWh × 5.50   =  136.40
  session fee                   =    2.00
  idle                          =    0.00
                                  ───────
  total                            138.40
```

The app computes none of that, during the charge or after it. It reads
`v_session_live` while the charge runs and `session_charges` once it closes,
and both are written by the same function. If the app and the database ever
disagree, the database is right and the app has a bug.

---

## The two variations worth running

**Reach the limit.** `--target-kwh 30` takes the pack from 31% past 80%. Watch
the whole chain fire: the reading that crosses 80% is the one that decides, the
shim logs `stopped SPR-ACC-U01 tx N — state of charge 80% reached the driver's
80% limit`, terminal 3 shows `RemoteStopTransaction accepted`, and the charge
closes on its own. Check afterwards that `sessions.stop_requested_at` is set
exactly once and that only one stop was sent, however many readings followed.

Until **migration 0016 is applied** this variation shows the old behaviour
instead: the fill passes the datum and keeps going, because the limit was drawn
and never enforced.

**Earn an idle fee.** Add `--stop-self` and leave the gun plugged in. Draw
stops, the grace period runs ten minutes, and GHS 0.50/min begins. The receipt
then has three lines instead of two, and the idle line is the one to check
against the clock.

## Resetting between runs

Nothing needs resetting. Each run opens its own session and the register
continues upward, which is what a real cabinet does. If a run leaves a session
open — you killed the simulator mid-charge and never stopped it — close it from
the console once that destination exists, or by hand:

```sql
update sessions set meter_stop_wh = <last reading>, ended_at = last_meter_at,
       stop_reason = 'Local', is_test = true, state = 'closed'
where reference = '<ref>' and ended_at is null;
```

`energy_wh` is a generated column and `session_charges` is written by the
trigger — set neither.

## What this run does not prove

- **Payment.** No money moves. The wallet is debited against its own ledger,
  not against MoMo; Paystack is not wired yet.
- **The real cabinets.** The simulator is faithful to the protocol, not to
  BESCORE's firmware quirks. The first real unit will surprise us somewhere.
- **The cloud functions.** These ran on your Mac. The deployed copies are the
  same code but have never had a gateway to reach.
- **SMS.** The dev sign-in bypasses it.
