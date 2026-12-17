# SPERO Charge — Direction D: the chosen blend

The client has chosen **a blend of Direction A (Instrument) and Direction B
(Daylight)**. Direction C (Accra) is not being built; it is archived.

Read both parent proposals before you design anything:

- `/home/claude/spero2/dir-a.html` — Instrument
- `/home/claude/spero2/dir-b.html` — Daylight

Read `/home/claude/spero2/BRIEF.md` too. Its brand measurements, its fixed
constraints and its account of what carries over from v1 all still bind.

## What the two parents already agree on

These are settled. They are not open for re-litigation; they are the floor the
blend is built on.

- **No cards, no shadows, no gradients, no glass, no blur.** Grouping is done by
  hairlines, ruling and air. Depth is type size, weight and space.
- **Type carries hierarchy, colour does not.** One figure per screen is set
  several times the size of its neighbours; everything else drops hard.
- **The orange is restored.** v1 dropped a third of the emblem. It comes back
  with a job.
- **Every changing figure is tabular**, and figures are set in a monospace.
- **Both themes are built from their own values.** The night theme is not an
  inversion of the day theme.

## What the blend takes from each

**From Daylight (B): the ground, the voice, the fields.**

- Paper is the default surface — a warm near-neutral, not white, not cream.
  The app is read outdoors in Accra and the default state is daylight.
- The typographic structure of a printed board: an enormous lead figure, then a
  hard drop to supporting figures, then small tracked caps for labels. Words in
  **Archivo**. The hierarchy is 3 steps, not 6.
- **Colour appears as a field with navy ink on it, never as coloured lettering.**
  This is why neither brand hex had to be shifted. White never touches orange or
  green. Orange and green never appear as text below their 700 step.
- **Radius means tappable.** Anything with a radius can be pressed; static things
  have none.
- Night is the same plate on different stock: the fields keep their hex and their
  navy ink, and only the ground and the ink ramp change.

**From Instrument (A): the devices, the rigour, the restraint.**

- **A graduated linear scale replaces every dial and every plain progress bar** —
  2% minor ticks, 10% major, a datum marking the charge limit, and the reading
  labelled at the head of the fill where a needle would be. Horizontal where the
  screen is wide, vertical where it is tall. This is the signature device.
- **Every figure and every label is monospaced** — **Azeret Mono**, tracked caps
  at 9–13 px for labels. Only running prose is set in Archivo. This is what makes
  it read as an instrument rather than a brochure.
- **The colour law**: navy `#183870` is the housing and the ink — the material
  the instrument is made of, and the largest colour by area in both themes.
  Green `#70B818` is **the live reading and nothing else** — one reading group
  per screen, read as a single object. Orange `#E88000` is **the actuator and the
  money** — the control you press and every GHS figure.
- Semantics live outside the brand: red stops and reports a fault, yellow
  cautions, grey is offline. None of them is ever decorative.
- One surface step and a hairline. There is no third surface anywhere.

## The three decisions the blend has to make, and the answers

Both parents had an answer to each of these and they differed. These are the
blend's answers, and they are now the law:

1. **Which ground is default?** Paper, from Daylight. The dark theme is a real
   night mode built from Instrument's panel values (`#070C14` and one step up),
   not a darkened paper. A driver in the Accra Mall basement gets the panel; a
   driver on Spintex Road at noon gets the paper.
2. **Where does orange appear as a field and where as a figure?** As a **field**
   when it is the actuator — the primary button, the live band. As a **figure**
   when it is money, in Azeret Mono at or above the 700 step on paper and at the
   brand value on panel. **Never both on the same screen.** On a screen with an
   orange button, money goes to ink and the unit label carries the meaning. This
   is Instrument's own stated weakness and the blend has to hold the line: it is
   a build rule, not a convention.
3. **How much does green get?** One reading group per screen — the fill, its
   label and its lamp, read as one object — plus the station bay inventory, which
   is the same instrument reporting availability. Green appears **zero times** on
   a screen where nothing is live. That absence is what makes it mean something.

## Fixed, whatever else changes

1. **The logo is never altered.** Not recoloured, inverted, filtered or rotated,
   and nothing is placed behind it — no disc, no plate, no glow. The supplied
   asset has a navy dome, green rays and an orange core and there is no reversed
   version, so on a dark surface the emblem stands alone or is not used. Map
   markers use the emblem on its own, never on a coloured disc.
2. 4.5:1 on text, 3:1 on large text and on meaningful graphics. Hairlines that
   only separate are exempt and must be marked as such.
3. 44 × 44 tap targets, whatever the visual size of the control.
4. Tabular figures on everything that changes.
5. Light and dark from the first line of CSS.
6. **Every figure derives from one model.** `/home/claude/spero2/parts/c-data.html`
   is that model and it is already written — the tariff, the session fee, the idle
   fee, the clock, the wallet, the vehicle, the completed sessions, the
   notifications and the helpers that derive money, range and state of charge from
   them. Read it. No screen invents a number, and no screen may disagree with
   another about money, energy or time.

## Ghana, which is not a style note

GHS 5.50/kWh. GHS 2.00 session fee. GHS 0.50/min idle after a 10-minute grace.
MTN MoMo is the first-class payment method and the +233 phone number is the
account. 24-hour clock. Accra place names. Direct sunlight. Expensive data and
connections that drop mid-session — every screen needs an answer for that, not a
spinner.

## Skills

`/home/claude/vendor/azizdlissiesprit_mobile-design-skill/references/` —
`visual-foundations.md` and `component-patterns.md` first. Also
`/home/claude/vendor/mobile-app-ui-design/`. Say in your report which you used
and what you took.
