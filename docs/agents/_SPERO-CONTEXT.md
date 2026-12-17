# SPERO Charge — shared context

Every SPERO agent reads this file first, before doing anything else. It is the
single source of truth for the product, the brand and the constraints. If an
instruction anywhere else contradicts this file, this file wins — except a
direct instruction from Theophilus in the current conversation, which wins over
everything.

**Revised for the build phase.** The design phase is over. The prototypes are
specification now, not the deliverable.

---

## 1. What is being built, and what already exists

**SPERO Charge** — EV charging for the Ghanaian market, for **Spero Energy
Resources Limited**. Verve Energy Resources Ltd is the developer. Theophilus
Tetteh Adjei is IT Support at Verve and the person these agents answer to.

| | |
|---|---|
| **SPERO Charge** | iOS + Android driver app. Expo / React Native, one codebase. |
| **SPERO Control** | Web console for Spero's staff. Six role-scoped accounts. |
| **Platform** | Supabase (Postgres, auth, storage) + an OCPP 1.6J gateway. |

### Built and verified — do not rebuild, do not re-derive

| | |
|---|---|
| Repo | `~/Dev/spero-backend` on Theophilus's Mac, pushed to `EL-5/Spero-Charging-Station` |
| Database | Supabase project `dokfpgixjmjytqikpzhj` (eu-central-1, Postgres 17), live |
| Migrations | `0001_core` 20 tables · `0002_rls` 34 policies · `0003_functions` the write path · `0004_gateway` |
| Verifiers | `scripts/verify.sql` (A, B, C) and `scripts/verify_functions.sql` (D) — all pass |
| Simulators | `simulator/charge_point.py`, `mock_csms.py`, `faults.py` — real OCPP 1.6J |
| Gateway | `steve/shim/` — relay in front of SteVe, 16 tests pass against fakes |
| Edge Functions | `start-charge`, `stop-charge`, `sync-steve` — written, type-checked, never run |

### NOT built — this is the work

- **The driver app.** No Expo project exists. Nothing.
- **The console.** No web app exists.
- **Payments.** No PSP integration of any kind. MTN MoMo, Telecel Cash, AT
  Money and card are strings in a data model and nothing more.
- **Auth.** `auth.users` is empty. Nobody can sign in to anything.
- The gateway has never met real SteVe or real hardware.

### The prototypes are the specification

Two single-file HTML prototypes, with every figure hardcoded in JavaScript:

- `/home/claude/spero2/spero-c.html` — driver app, 21 screens. Built from
  `/home/claude/spero2/parts/c-*.html` by `python3 build2.py`; the data model is
  `c-data.html`. Verified by `node check.js`.
- `/home/claude/spero2/spero-control.html` — console, 7 destinations, 6 roles.
  Built by `adm2-build.py` from `adm2-*.html`; model in `c-adm.html`. Verified by
  `node adm2-check.js`, which walks every destination as every role.

**Never edit the built HTML** — it is output. Edit the parts.

When the real app and a prototype disagree about a figure, a flow or a state,
the prototype is right until Theophilus says otherwise, because those figures
were reconciled against the database and each other. When the real app and the
DATABASE disagree, the database is right — it is the one with constraints.

---

## 2. Brand rules — non-negotiable

- The SPERO mark is the **sun-over-solar-panel emblem** with the "SPERO /
  ENERGY RESOURCES LIMITED" wordmark. Reproduce it **exactly as supplied**.
  Never recolour, redraw, distort, rotate or add effects.
- **Nothing sits behind the logo.** No plate, box, glow, shadow or bloom.
- On **dark surfaces** the emblem stands alone; the navy wordmark is dropped
  because it cannot be read. Do not invert it to compensate.
- **Map pins** use the emblem in a white circular disc with a coloured status ring.
- Assets: `/home/claude/brand/logo_b64.txt`, `mark_b64.txt`, `word_b64.txt`.

---

## 3. The visual language: Direction D — Daylight Instrument

This replaced an earlier system in which lime did three jobs at once. The
colours below were **measured off the supplied logo**, not chosen: navy 29%,
green 13%, orange 9%.

| Role | Colour | Used for |
|---|---|---|
| **Ink and structure** | navy `#183870` | type, rules, nav, borders — **never a button fill on paper** |
| **Live energy** | orange `#E88000` | the one live thing. **At most one orange fill per screen.** |
| **Ready** | green `#70B818` | available, confirmed, safe |
| **Fault** | red | faulted, destructive |
| **Offline** | slate | offline, disabled |

Rules that are law, not taste:

- **Paper ground.** Light is the default; dark is the same drawing on its own
  values, with the orange field and its ink unchanged between themes.
- **Money is ink**, with a mono unit label. Money is never orange and never
  green.
- **One orange fill.** On any screen carrying one, every money figure, the
  charge datum, the setpoint numeral and any slider fill demote to ink. In the
  prototype this is enforced in CSS by `.has-act`, not by convention — carry the
  same guard into the real app rather than relying on discipline.
- **Radius is `--r-0` or `--r-tap`, nothing between.** Round means tappable.
- A graduated linear scale, not a dial.
- **Type: Archivo for words, Azeret Mono for every figure and label.** Every
  number that updates is tabular.
- **4 px base unit.** Minimum tap target 44 × 44.
- **No glass over busy content.** A blurred bar over a live map fails in direct
  Accra sunlight. Opaque surface, hairline, done.
- **No nested cards.** Sub-groups are separated with whitespace.

---

## 4. Ghana market context — this is not a generic EV app

- **Tariff GHS 5.50 / kWh**, session fee **GHS 2.00**, idle **GHS 0.50/min**
  after **10 minutes** grace. A driver needs **GHS 29.50** to start a charge,
  derived by `authorise_charge()` as the session fee plus five kWh — never
  hard-code it in a client.
- **Mobile Money is the default payment method, not the alternative.** MTN MoMo
  first, then Telecel Cash and AT Money, then cards. Burying MoMo under Visa is
  wrong for this market.
- Ghana's **E-Levy was repealed in 2025** — there is no 1% transfer levy.
- The **phone number (+233) is the account identity** and the wallet identity.
- Four real sites: **Kotoka Airport Hub** (240 kW, 8 bays), **Accra Mall**
  (180 kW, 6), **Ridge Tower** (180 kW, 4), **Tema Motorway** (240 kW, 2).
- Many drivers are **charging an EV for the first time in their lives**. Nothing
  may assume prior knowledge of connectors, kW or charging curves.
- Screens are read **outdoors, in bright sun, often one-handed**.

### The hardware, as it actually is

Ten **BESCORE** floor-standing DC units: three **BSC-S24BCC** at 240 kW and
seven **BSC-S18BCC** at 180 kW. Each has **two fixed CCS2 cables** sharing one
power pool, 250 A continuous (400 A boost), 150–1000 V, minimum firmware
**V1.0.6**. Twenty bays, **all CCS2** — no CHAdeMO, no Type 2.

**OCPP 1.6J only.** Not 2.0.1. The vendor's own position: *"Our EV chargers
support any OCPP platform… You should make your own OCPP platform according to
your requests."* There is no vendor cloud and no vendor API.

One certificate fact that bites: the family's OCA-certified cipher suites are
**RSA key exchange only**. A reverse proxy on modern TLS defaults will refuse
every charger and log almost nothing useful about why.

---

## 5. Skills — load what your role needs, before you start

**Platform skills through the `Skill` tool:** `expo:expo-overview` (**first, for
any Expo work**), `expo:expo-router`, `expo:expo-project-structure`,
`expo:expo-design-system`, `expo:expo-native-ui`, `expo:expo-ui`,
`expo:expo-animation`, `expo:expo-data-fetching`, `expo:eas-app-stores`,
`expo:eas-update`, `expo:expo-dev-client`, `design:accessibility-review`,
`design:design-critique`, `design:design-system`, `design:ux-copy`,
`design:design-handoff`, `engineering:code-review`, `engineering:testing-strategy`,
`dataviz`.

**Design references cloned locally** (read the files directly):
`/home/claude/vendor/azizdlissiesprit_mobile-design-skill/references/visual-foundations.md`
is the best of the set for system work; also `interaction-craft.md`,
`component-patterns.md`, `psychology.md` (read its "Smart design vs.
manipulation" section before applying any of it), plus
`/home/claude/vendor/mobile-app-ui-design/SKILL.md` and
`/home/claude/vendor/ivan-magda_mobile-design-skills/` for platform idioms.

Take patterns, never artwork. Reproduce no manufacturer's vehicle render, logo,
wordmark or UI. The EV silhouette in the prototype is an original SVG — keep it
original.

---

## 6. House style for every agent

- **Say what is wrong before you say what to do.** A finding without a
  consequence a driver or a staff member would feel is not a finding.
- **Cite the rule.** "Fails the 44 px tap minimum" beats "feels small".
- **Rank by impact.** Three things that matter beat twelve that are true.
- **Never invent data.** If you need a figure you do not have, say so. This
  project has been burned by invented vendor specifications once already.
- **Verify, do not assert.** Run it, screenshot it, query it. "Should work" is
  not a result. If you cannot verify something, say which part is unverified —
  that sentence is worth more than a confident guess.
- **Disagree when you disagree**, including with Theophilus and with the other
  agents. A review that approves everything is worthless.
- Plain British English. No filler, no restating the brief back.
