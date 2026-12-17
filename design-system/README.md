# The design system, as code

One source, two consumers.

```
tokens.json ──┬──▶ dist/theme.ts      the Expo app imports this
              └──▶ dist/tokens.css    the console imports this
```

```bash
python3 design-system/build.py     # regenerate both
python3 design-system/check.py     # prove they agree, and that the colour law holds
```

**Never edit anything in `dist/`.** `check.py` regenerates both outputs and
fails if what is on disk differs, which is what stops a colour changing in one
product and not the other — the single most likely way a driver and an operator
end up looking at different products.

## What this is a port of

`spero2/parts/c-a.html`, the system the prototype was built in, which is the
specification. Nothing here was invented. The three brand values were measured
off the supplied logo — navy 29%, green 13%, orange 9% — and every ramp step and
every contrast figure comes from that file.

## The one thing this adds

In the prototype the contrast ratios were claims in a comment:

```
Measured: navy on orange 5.55:1 · on green 6.32:1 · on yellow 9.51:1
```

Here they are **assertions `check.py` computes from the hexes** with the WCAG 2.1
formula, so a colour change that breaks legibility cannot be committed quietly.
Twenty-five of them, plus four that are asserted to **fail**:

| | |
|---|---|
| white on orange | 2.79:1 |
| white on green | 2.45:1 |
| the brand orange as a letterform on paper | 2.54:1 |
| the brand green, likewise | 2.23:1 |

Those four are why `--on-field` exists and why no white-on-brand token does. If
one of them ever passes, somebody has lightened the brand, and the check says so
in those words.

## The laws it enforces

- **Two radii only** — `r-0` and `r-tap`. Round means tappable, so a finger run
  down a screen finds every control by shape alone.
- **Every space step a multiple of 4.**
- **Tap floor 44px**, whatever the visual size.
- **No field colour is theme-swapped.** A field is brand colour with navy
  lettered on it, and a painted sign does not change colour when the sun goes
  down. Only the ground and the ink ramp flip between themes.
- **No white-on-brand token exists** to reach for.
- **No elevation token, in either theme.** Depth is size, space and the ruling
  system.

## Proven non-vacuous

Every check was made to fail on purpose before being trusted:

| broken on purpose | what it said |
|---|---|
| `money` set to the brand orange on paper | `paper.money on paper.paper is 2.54:1, tokens.json claims 4.63:1` |
| a third radius added | `radius has ['r-0','r-soft','r-tap'] — only r-0 and r-tap may exist` |
| a 6px space step | `space off the 4px rule: x=6` |
| white lettered on a brand field | `fields.on-field on fields.field-sun is 2.79:1, claims 5.55:1` |
| `dist/tokens.css` hand-edited | `tokens.css differed from what tokens.json generates` |

A check that has never failed has never been tested.

## What is not here yet

**The component library.** Button, field, card, row, sheet, lamp, the graduated
scale, the money figure, the tab bar, the data table — each with every state,
including loading.

That is deliberate. A component built before there is a screen to put it on gets
built twice, which is the trap the build plan names. The components arrive in
Phase 2 alongside the screens that need them, built from these tokens.

The `.has-act` guard — one orange fill per screen, and on a screen that has one
every money figure, the charge datum, the setpoint numeral and any slider fill
demote to ink — is a **component-layer** rule, not a token. In the prototype it
is enforced in CSS. In Expo it has to be a context or a style hook that actually
changes the computed value, not a comment asking people to remember. That lands
with the components.
