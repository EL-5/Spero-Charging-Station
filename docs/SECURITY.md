# What the app is allowed to believe, and what it is allowed to do

Two questions, audited together, because they are the same question asked from
two directions: *can a figure on a screen be wrong?* and *can a phone change
something it should not?*

The answer that governs both: **the database decides, the app displays.** A
figure the app worked out itself is a second opinion, and a second opinion
drifts. A table the app can write is a rule enforced by hope.

---

## 1 · Nothing is reckoned in the UI

### What was wrong

`screens/charging.tsx` multiplied kWh by the tariff and idle seconds by the
idle rate, and `hooks/use-charge.ts` did the same again in its `estimate`. The
comment above that code claimed it was "the same arithmetic on the same tariff".
It was not:

| | the app did | the database does |
|---|---|---|
| idle basis | `idle_accrued_seconds` — every second the gun stayed in, grace period included | `idle_seconds` — the billable remainder after the grace period |
| idle cap | ignored | `least(idle_amount, tariff.idle_cap)` |

So a driver who left the gun in was shown an idle fee they were never going to
be charged, and the overstatement had no ceiling. The receipt was always right;
the screen the driver watched for twenty minutes was not.

### What it is now

One function, `price_session(energy_wh, idle_seconds, idle_accrued_seconds,
tariff)`, is the only arithmetic that turns energy and time into cedis. Two
things read it and nothing else computes:

- `compute_session_charges` — the close trigger, which writes the receipt.
- `v_session_live` — the running figures, which the app reads.

`price_session` is SECURITY DEFINER for a reason: a driver may only read
tariffs whose state is `published`, and a session's tariff may since have been
superseded. Pricing a charge must not depend on whether its tariff is still on
sale.

**Proof it changed nothing it should not:** all ten historical sessions were
re-priced through the new function and compared field by field against the
`session_charges` rows written by the old one. Ten of ten match — kWh, energy,
fee, idle minutes, idle amount and total — including the sessions that carry
idle fees and the canonical 24.8 kWh charge at GHS 138.40.

### What the app still works out, and why that is allowed

- **Range in kilometres** (`kwh × car.km_per_kwh`). Not money. The car's
  figures come from the driver's own garage entry and the screen says "about".
- **Elapsed time** (`now − started_at`). The clock is the one thing a phone
  genuinely knows without asking, and it is what lets the screen tick between
  readings instead of looking frozen.
- **Staleness** (`now − last reading > 90s`). Deliberately computed locally:
  a screen that can only notice staleness when fresh data arrives can never
  notice that none did. The database now states the same ninety seconds in
  `v_session_live.stale`, so the two agree.

### Still outstanding

- `screens/wallet.tsx` computes a top-up floor as `session_fee + 5 ×
  energy_per_kwh` and a "kWh remaining" as `balance ÷ energy_per_kwh`. Neither
  is billed, both are advice, but both are tariff arithmetic in a client and
  belong in a view.
- `hooks/use-vehicles.ts` sends `usable_kwh` and `km_per_kwh` from the client
  when adding a car. A driver can claim a 900 kWh pack and get nonsense range
  estimates — their own screen, their own problem, but the right fix is a
  trigger that copies those from `vehicle_catalogue` and ignores what was sent.

---

## 2 · The app can only do what it does

### What was wrong

**Functions.** Eight SECURITY DEFINER functions were callable with the app's
publishable key — which ships inside the app, so `anon` is not "nobody", it is
"anybody with a phone". Seven were defended in depth by `require_staff()`.
`shim_bay_state()` was not defended at all, because only the gateway was ever
meant to reach it: anyone could tell the database that every bay at Kotoka was
faulted, or that an occupied one was free.

**Tables.** `authenticated` held INSERT, UPDATE and DELETE on twenty-one
tables — `wallets`, `wallet_movements`, `sessions`, `session_charges`,
`tariffs`, `chargers`, `sites`, `staff`, `roles`, `audit_log`. Row-level
security held every one of them, because none has a write policy and no policy
means deny. Nothing was exploitable *through those*.

**One place the grant and a policy met, and it was exploitable.** `drivers` has
`driver_self_update` — rightly; the app writes a name and a charge limit — and
the grant covered every column of the row. The policy only asks that the row
still be yours afterwards, so a signed-in driver could change:

- `ocpp_id_tag` — the token the gateway authorises a charge by. **Set it to
  another driver's tag and the next charge is billed to their wallet.** One
  UPDATE, from the app's own key.
- `state` — a blocked driver unblocks themselves.
- `blocked_reason`, `blocked_by` — and erases why.

`auth_uid` was already safe: the policy's check is `auth_uid = auth.uid()`,
which a row pointed at someone else fails.

**And one view that was wide open.** The first sweep covered tables and
partitions and missed views. Most views here are joins or aggregates, so
Postgres will not write through them whatever the grant says. `v_sites_public`
is not — it is a plain filtered select over `sites`, so Postgres treats it as
auto-updatable, and the view is owned by `postgres` without
`security_invoker`, so a write through it runs with the owner's rights and
**never meets sites' row-level security at all.** `anon` held INSERT and UPDATE
on it: rename Kotoka Airport Hub, move its coordinates into the sea, change the
opening hours every driver plans around, or add a site that does not exist.

### What it is now

Every write privilege was revoked from `anon` and `authenticated` across every
table, partition and view, and then granted back by hand — four grants, matched
one to one against the only four write calls in the entire app:

| granted | to | because |
|---|---|---|
| `UPDATE (first_name, last_name, email, momo_msisdn, default_psp, payment_label, charge_limit_pct, deletion_requested_at)` | `drivers` | `screens/profile.tsx`, `hooks/use-charge-limit.ts` |
| `INSERT, UPDATE, DELETE` | `vehicles` | `hooks/use-vehicles.ts` — three policies already scope every one to `driver_id = auth_driver_id()` |
| `UPDATE (read_at)` | `notifications` | `hooks/use-notices.ts` marks a notice read |
| `INSERT, DELETE` | `driver_favourites` | `hooks/use-notices.ts` stars a site |

`msisdn` is deliberately absent: a phone number is the sign-in identity, and
changing it has to go through verification, not a PATCH. `ocpp_id_tag` and
`state` are absent because they were never the driver's to set.

**`anon` is granted nothing at all.** An unauthenticated caller reads the public
site list and the published tariff, and writes nothing, ever.

### The pattern to keep

Migration 0005 granted EXECUTE broadly, and a per-function `revoke from public`
does not undo a grant made directly to `anon`. Every function written since
0006 names its grantee explicitly, and none of those was ever exposed. So:

1. Name the grantee. Never grant to `PUBLIC` and trust a later revoke.
2. A view is not read-only because it is called `v_something`. Grant SELECT and
   nothing else, and set `security_invoker = true` on any view whose base
   table's row-level security is worth honouring.
3. Grant columns, not tables, wherever a policy allows the row through.
4. Staff actions that move money or change the estate go through a SECURITY
   DEFINER function that checks the role and the limit — never a table grant,
   which would hand every role the same power and leave the capability matrix
   describing a fiction.

### A consequence for the console

The staff console signs in as a person, so its writes also arrive as
`authenticated`. After these migrations it cannot write `chargers`,
`connectors`, `sites` or `tariffs` — which is correct. The add-a-charger wizard
needs a function of its own, not a grant.

---

## 3 · The limit the system promised and did not keep

`drivers.charge_limit_pct` was drawn on the gauge as a datum and counted toward
by the "time to 80%" estimate, and **nothing anywhere acted on it.** Not the
app, not the Edge Functions, not the gateway, not the database. A driver who set
80% was charged to 100% and paid for it. The limit screen said "charging stops
as soon as this is set", which was not true.

The stop has to travel over OCPP, so only the gateway can issue it — but the
gateway must not be the one deciding, or the limit becomes a rule written in
Python beside a stale copy of the driver's row. So:

- `shim_meter_value` decides, on the reading that crosses the limit, and claims
  `sessions.stop_requested_at` **in the same UPDATE that decides**. Exactly one
  reading can win, even if two frames arrive together or the shim restarts
  mid-charge.
- It returns `stop_now` and the transaction id. The shim obeys and sends
  `RemoteStopTransaction`. There is no percentage anywhere in `app.py`, and
  there must never be one.
- A session with no transaction id yet is not claimed, because a stop we cannot
  issue would burn the one chance to ask.
- A stop that cannot be carried out is counted (`Mirror.stop_failed`) and logged
  loudly rather than silently retried.

Nine tests in `steve/shim/metertest.py` prove the gateway obeys and never
reasons: a stop is carried once with the right charge point and transaction id,
a reading below the limit sends nothing, an answer with no verdict sends
nothing, and every way of failing is counted rather than raised — because a
mirror that throws stops mirroring everything behind it.

---

## How to re-run this audit

```sql
-- 1 · what anon and authenticated may write. Expect four rows, all authenticated.
select table_name, privilege_type, count(*) as ncols
from information_schema.column_privileges
where table_schema = 'public' and grantee in ('anon','authenticated')
  and privilege_type in ('INSERT','UPDATE','DELETE')
group by table_name, privilege_type order by table_name;

-- 2 · which of our functions they may call. Expect only the four auth_* helpers
--     for anon, and the staff functions for authenticated.
select p.proname,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_can,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_can
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
left join pg_depend d on d.objid = p.oid and d.deptype = 'e'
where n.nspname = 'public' and p.prokind = 'f' and d.objid is null
  and (has_function_privilege('anon', p.oid, 'EXECUTE')
    or has_function_privilege('authenticated', p.oid, 'EXECUTE'))
order by p.prosecdef desc, p.proname;

-- 3 · which views Postgres would write through. Any YES here must have no
--     write grant and should set security_invoker.
select table_name, is_insertable_into, is_updatable
from information_schema.views where table_schema = 'public'
order by (is_insertable_into = 'YES') desc;

-- 4 · the pricing has not drifted. Every row must read true.
select s.reference, sc.total = p.total as agrees
from sessions s
join session_charges sc on sc.session_id = s.id
cross join lateral price_session(s.energy_wh, s.idle_seconds,
                                 s.idle_accrued_seconds, s.tariff_id) p;
```

And in the app, the one grep that matters:

```bash
grep -rn "tariff\.\(energy_per_kwh\|session_fee\|idle_per_min\) *\*\|\* *tariff\." app/src
```

Anything it finds is money being worked out in a phone. Today it finds exactly
one line — `screens/wallet.tsx:67`, the top-up floor listed as outstanding
above. If it ever finds two, something regressed.
