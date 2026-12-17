# SPERO Charge — build plan for the applications

**Verve Energy Resources Ltd, for Spero Energy Resources Limited · 17 Dec 2026**

The backend is built and verified. The two applications people touch are not
started. This is the plan for those, and for the pieces between them and real
hardware.

---

## Where this starts from

| | |
|---|---|
| Database | Live on Supabase `dokfpgixjmjytqikpzhj`. 20 tables, 34 policies, 4 migrations, all verified against the project itself. |
| Business rules | Money computed at close from the tariff in force at start. §7 role limits, refund caps, append-only ledger. 20 assertions pass; non-vacuity proved. |
| OCPP | Three simulators speaking real 1.6J. A gateway (shim) with 16 passing tests. |
| Edge Functions | Three, written and type-checked. Never executed. |
| **Driver app** | **A 21-screen HTML prototype with hardcoded data. Not an app.** |
| **Console** | **A 7-destination HTML prototype with hardcoded data. Not an app.** |
| Payments | Nothing. |
| Auth | Nothing. `auth.users` is empty. |

Two things follow from that table. The hard part — the part that is expensive
to discover was wrong later — is done and tested. And from a user's point of
view the product is at zero: nobody can sign in, charge or pay.

**The prototypes are the specification.** Every flow, state and figure in them
was reconciled against the database and against each other, and a QA pass
through them found real defects. Nothing in this plan redesigns them. The work
is to build them for real, and to build the half a prototype cannot have: what
happens when things fail.

---

## How the work is run

Five agents, each with a written brief in `.claude/agents/`:

| Agent | Owns |
|---|---|
| **chief of staff** | the plan, sequencing, arbitration, the decision log, definition of done |
| **design systems** | tokens and components as code, one source feeding app and console |
| **UX designer** | flows, screen states, copy, recovery paths |
| **UI designer** | the screens themselves, in Expo and in the console |
| **QA reviewer** | verification, with a veto on accessibility, tap targets and money |

**What these five do not cover**, stated plainly so it is not quietly assumed:
backend and database changes, payment integration, the OCPP gateway beyond its
fixed contract, and anything needing a Spero signature. Those route to
Theophilus.

**Definition of done**, for every item in every phase:

- it runs on a device or in a browser, not just in a diff;
- QA has walked it in both themes at 390 px and at desktop width;
- design systems confirms tokens only, no hardcoded values;
- it reads from Supabase, not from a constant;
- every figure traces to a row, and the money figures match `scripts/verify.sql`.

Estimates below are **effort, not calendar**, and assume one person with these
agents. Nothing here is a commitment to a date.

---

## Phase 0 · Close the loop

**Goal:** everything already built is proven against the real project, so later
phases are not debugging foundations. **~3 days. Nothing else starts cleanly
until this is done.**

| | |
|---|---|
| Console sign-ins | Run `scripts/create_staff_users.py --yes`. Six staff accounts through the Auth admin API, linked to `staff.auth_uid` by phone. Needs the project's service key, which only Theophilus can supply. |
| Section C on the live project | Re-run `scripts/verify.sql` against `dokfpgixjmjytqikpzhj`. All six roles plus anonymous, proven there rather than only locally. |
| Edge Functions deployed | `supabase functions deploy`. Then exercise what works without a gateway: a low wallet must refuse with the database's own sentence; a healthy one must reach "Charging is not connected yet". |
| SteVe up for real | `docker compose up -d --build` in `steve/`. Settles the two things its documentation does not: whether the REST API answers at `/api/v1` or `/steve/api/v1`, and the field names in its `Transaction` schema. |
| Shim against real SteVe | Both suites again, this time with SteVe behind it instead of a fake. |

**Done when** a staff member can sign in, section C passes on the live project,
and a simulated charge completes through the shim into real SteVe and appears
in `sessions`.

**Risk:** SteVe's released 3.15.0 may not ship the API its master snapshot
documents. If so, the shim falls back to driving SteVe's web UI, which is
slower to write and more brittle — and is the moment to consider writing the
gateway outright rather than wrapping SteVe at all.

---

## Phase 1 · The system as code

**Goal:** one definition of the visual language, generated into both consumers.
**design systems. ~1 week.**

- A single token source → a TypeScript theme for Expo **and** CSS custom
  properties for the console. Generated, never maintained twice.
- A CI check that fails when the two disagree, **shown to have failed** when
  deliberately broken.
- The component library: button, field, card, row, sheet, lamp, graduated
  scale, money figure, tab bar, data table — every state, including loading.
- Dark mode from its own values. The orange field and its ink identical in both.
- The `.has-act` guard ported as a mechanism, not a convention: in Expo a
  context or style hook that actually changes the computed value.

**Done when** a component renders identically in a React Native screen and a
console page from the same token, and the drift check has been seen to fail.

---

## Phase 2 · Driver app — the spine

**Goal:** a real Expo app a real person signs into and navigates.
**UI + UX + design systems. ~2 weeks.**

- Expo project, Expo Router, the structure from `expo:expo-project-structure`.
- **Phone OTP sign-in.** +233, the OTP step, and the link from `auth.users` to
  `drivers.auth_uid`. This is the first thing that has never existed.
- Profile setup and the vehicle garage, against `vehicle_catalogue` and
  `vehicles`.
- The data layer: typed Supabase client, generated database types, and the rule
  that a screen reads a view or calls a function and never computes a figure.
- Home and map, reading `v_sites_public` and `v_site_availability`.
- The state table for every screen, written by UX before the screen is built.

**Done when** a new phone number signs up, adds a car, and sees the four real
sites with live availability off the database.

**Depends on** Phase 1 for tokens; Phase 0 for auth existing at all.

---

## Phase 3 · Driver app — the charge

**Goal:** the thing the product is for. **UI + UX. ~2–3 weeks.**

- Station, bay, scan and the start flow, calling `start-charge`.
- The live session screen: the graduated scale, kW, kWh, money accruing, all
  from `sessions` and `meter_values` over Realtime.
- Stop, via `stop-charge`, and the receipt from `session_charges`.
- History and the monthly summary from `v_driver_month`.
- **The failure half, which is most of the work:**
  - reopening the app mid-charge, and mid-charge-that-has-since-ended;
  - the charger that never answered — `stop-charge` returns
    `needs_manual_close`, so what does the driver see and do;
  - charging while the phone has no signal, without implying the charge stopped;
  - a stale reading shown as stale, never as live;
  - the same account signed in on two devices with one charge.

**Done when** a simulated charge completes end to end from the app, and the
receipt reads GHS 138.40 for 24.8 kWh at the Standard tariff — the same figure
`verify.sql` asserts, arrived at through the whole stack.

**Depends on** Phase 0 (the gateway answering) and Phase 2.

---

## Phase 4 · Console — the operator's day

**Goal:** Spero's staff can run the estate. **UI + UX + QA. ~2–3 weeks.**

- Shell, auth, and the six roles reading their real rail from `roles` and
  `staff`.
- Today, Chargers, Charging now, Problems — against `v_bay_state`, `sessions`,
  `faults`.
- The commissioning wizard, which is how a charger becomes a bay, and the only
  path by which `chargers` and `connectors` rows are created.
- Money, Drivers, Settings — `credit_wallet`, `refund_session`,
  `close_session_manually`, each enforcing its own §7 limit server-side.
- **Privacy, checked on the rendered screen and not only in the query.** A site
  host sees no driver name, no phone, no serial, no OCPP, no telemetry. Finance
  sees no serial, OCPP or telemetry. The prototype shipped a host screen
  carrying OCPP, firmware and heartbeat, and that is the single most likely
  defect to recur.

**Done when** QA has walked all seven destinations as all six roles, in both
themes, and every figure agrees with the database.

**Can run in parallel with Phase 3** — different surfaces, same tokens.

---

## Phase 5 · Money

**Goal:** a driver can top up and Spero gets paid. **Theophilus, not these
agents. Gated on commercial agreements, so it starts now in parallel.**

This is its own project. Nothing in it is design work, and no design agent
should scope it.

- Provider selection and merchant agreements: MTN MoMo first, then Telecel Cash
  and AT Money, then cards. **Mobile Money is the default, not the fallback.**
- Collections: top-up initiation, the callback, and the fact that MoMo is not
  instant — the wallet needs a pending state the UX agent has to design.
- Reconciliation against `wallet_movements`, which is append-only and already
  the single source of truth for a balance.
- Payouts to site hosts, against `host_share_amount`, already computed per
  charge.
- Refunds and chargebacks through `refund_session`, which already caps them at
  what the charge cost and refuses a double refund.
- Compliance: what Spero must hold, and what the app may never store.

**Nothing bills anyone until this exists.** Until then the wallet is a ledger
with no way to put money in it.

**Note:** Ghana's E-Levy was repealed in 2025, so there is no 1% transfer levy
to model.

---

## Phase 6 · Hardware truth

**Goal:** it works with the actual BESCORE units. **Gated on the units landing
in Ghana.**

- One unit on a bench, speaking OCPP 1.6J to the shim. Firmware **V1.0.6**
  minimum; two of the ten report V1.0.4 and must be updated.
- **Security profile 2: TLS and HTTP basic per charge point.** The certified
  cipher suites for this family are **RSA key exchange only**
  (`TLS_RSA_WITH_AES_128_GCM_SHA256`, `TLS_RSA_WITH_AES_256_GCM_SHA384`). A
  reverse proxy on modern defaults will refuse every charger and log almost
  nothing about why. Budget a day for this alone.
- The six fault scenarios from `simulator/faults.py` reproduced on real
  hardware, especially the two that send no error code: a bay reporting
  Charging at 0 W, and a site that simply stops answering.
- Meter accuracy against the unit's own display, because the receipt is
  computed from the register.

**Done when** a real car takes a real charge from a real unit and the receipt is
right to the pesewa.

---

## Phase 7 · Pilot at one site

**Goal:** find what only reality finds. **One site — Kotoka Airport Hub, 8 bays.**

- Staff and a handful of invited drivers only.
- Real money, small amounts, with a refund path staffed by someone who answers.
- Watch: session success rate, the charges that needed ending by hand, top-ups
  that stalled, and what support is actually asked.
- A daily close by finance against `v_wallet_proof` — the balance must
  reconstruct from the ledger every day, and a non-zero drift is an incident.

**Done when** a week passes with no money defect and no charge that could not
be accounted for.

---

## Phase 8 · Launch

- The other three sites.
- App Store and Play submission, with `expo:eas-app-stores`.
- Monitoring and alerting on charger connectivity, failed starts, wallet drift.
- The six role manuals updated to match what shipped, and the
  connect-a-charger runbook retested by someone who has not seen it before.
- Over-the-air updates via EAS.

---

## What gates what

```
Phase 0 ──┬──▶ Phase 2 ──▶ Phase 3 ──┐
          │                           ├──▶ Phase 7 ──▶ Phase 8
Phase 1 ──┴──▶ Phase 4 ──────────────┤
                                      │
Phase 5 (parallel, gated commercially)┤
Phase 6 (gated on hardware) ──────────┘
```

**The critical path is 0 → 1 → 2 → 3.** Phase 4 can run alongside Phase 3 once
the tokens exist. Phase 5 is the one that can quietly become the blocker: it
depends on agreements nobody in this plan controls, and without it there is a
charging app that cannot take money. **Start it first, in parallel, today.**

Phase 6 is gated on the units arriving, but Phases 0–4 do not wait for them —
that is the whole purpose of the simulators.

---

## The three risks worth naming

1. **Payments.** The only phase with an external dependency and no workaround.
   Everything else can be built and proven against simulators; this cannot.
2. **SteVe.** It is a stopgap, and every day it runs is a day two databases can
   disagree. `sync-steve` exists to find that disagreement rather than hide it.
   If Phase 0 finds its API is not usable, writing the gateway outright is
   probably cheaper than wrapping it.
3. **Building a screen before its data exists.** It gets built twice. This is
   why Phase 0 comes before Phase 2, and why no screen in this plan is built
   against a constant.

---

## What does not change

Three vendor changes have already cost one file each, because the control
centre is a standards-compliant OCPP 1.6J central system and not a vendor
integration. The database holds the money rules, so no client can disagree with
them. Both of those properties are worth protecting through every phase above:
**no figure is computed in a client, and no rule lives in two places.**
