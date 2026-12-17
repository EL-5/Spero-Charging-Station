# SPERO Charge — the component contract

Written by the design-systems agent. These class names are the contract four
designers build 21 screens against. Do not rename them per screen, do not invent
a component that is already here, and do not type a hex code or a px value that
is not on the scale — if you need a value that does not exist, ask for it.

Tokens: `/home/claude/spero2/parts/c-a.html` · Components:
`/home/claude/spero2/parts/c-b.html` · The rendered reference, with every state
in both themes and a live contrast audit, is the **Foundations** and
**Components** tabs of the build.

## Four laws enforced in CSS, not by convention

1. `.field, .field * { color: var(--on-field) }` — white can never land on
   orange or green, however a screen is assembled.
2. **`.has-act` on `.screen`** demotes every `.is-money`, the `.money.total`
   figure, the charge datum, the setpoint numeral and the limit slider to ink.
   Put it on any screen that carries an orange fill. Orange is never both the
   actuator and the money on one screen.
3. Both brand ramps are cut so the 700 step clears 4.5:1 on the paper ground, so
   `var(--money)` and `var(--ready)` are safe wherever you type them. **Nothing
   on the recessed step (`--paper-lo`) carries a money figure** — orange falls to
   4.23:1 there.
4. Radius is `--r-0` or `--r-tap` and nothing else exists. Round means tappable.

## Shell

- `.device` / `.devx` → `.screen` — 390 × 844 case, 372 × 826 screen, squared,
  hairline and registration ticks. `.devx` is the same case for doc demos.
- `.screen` — add `.has-act` when the screen carries an orange fill.
- `.sb` > `span` + `.island` + `.r` — status bar, 48px. `.sb.onfield` on a field.
- `.appbar` > `img[data-logo=mark]` + `.nm` — the emblem hides itself on night
  stock, because there is no reversed logo.
- `.navbar` > `.ibtn` + `.ttl` + `.ibtn`
- `.body` > children — scrolls. `.pad` 20px gutter · `.stack` 16 · `.stack-sm` 8
- `.row` (+ `.btw`, `.base`) · `.grow` · `.trunc` · `.spacer`
- `.divider` · `.divider.med` · `.divider.heavy` — the three ruling weights
- `.tabbar` > `.tabitem[.on]` > `.live` + svg + `.lab` — 76px, solid
- `.scrim` + `.sheet` > `.grab` + content · `.dock` > `.btn` · `.hbar[.lt]`

## The instrument

- `.gscale` > `.track`>`.fill` + `.datum` + `.ticks`>`i[.maj]` + `.nums`>`span[.set]`
  + `.head`
- Build it with the globals **`scaleH(pct, limit, {cls, head, unit})`** and
  **`scaleV(pct, limit, {…})`** — call them inside a render function, never at a
  file's top level. `limit: null` for no datum.
- Variants `.v` vertical · `.on-field` · `.is-idle` · `.is-bad` · `.is-pending`.
  H is 76px tall; V is 128 × 224.
- It replaces every dial and every plain progress bar in the product.

## Structure

- `.cell` > `.v`(+`.u`) + `.k` · `.cell.lead` promotes the figure 26 → 38px
- `.board[.top][.flush]` > `.cell` — replaces v1's `.metric`, `.trio`, `.spec`
- `.ghd` > `.lab-i` + `.r` · `.group[.closed]` > rows
- `.fact[.total]` > `.k` + `.v`(+`.u`) — a fact never flashes on touch
- `.statline` > `span`>(figure + `i` unit)
- `.field[.ready][.caution]` > `.lv` + content · `.frule`

## Controls

- `.btn` + `.btn-act` | `.btn-ink` | `.btn-line` | `.btn-quiet` | `.btn-stop`
  [`.wide` > `span` + `.sub`] [`.btn-sm`] · `.btnrow`
  States: `:active`, `:focus-visible`, `.is-loading`, `[disabled]`
- `.ibtn` > svg + `.badge[.quiet]` · `.splitact[.bad]` > two `button`s
- `.ctrlrow` > `.ctrl[.on][.is-disabled]` > `.c` + `.lab`
- `.input` > `.inpl` + `.inp`(`.pre`, `input`, `.ph`) + `.hint[.bad]`
  States `.is-focus` / `:focus-within`, `.is-error`, `.is-disabled`
- `.otp[.is-error|.is-ok|.is-locked|.is-disabled]` > five
  `input.digit` (`autocomplete="one-time-code" inputmode="numeric"`)
- `.sliderhd` > `.lab` + `b` · `.slider[.is-disabled]` > `.trk`>`i` + `input[type=range]`
- `.stepper[.wide][.is-disabled]` > `button` + `.v`>`small` + `button`
- `.tog[.on][.is-disabled]` > `i` · `.chip[.on][disabled]` · `.chiprow`
- `.flag.ok|.live|.warn|.bad|.off` > `i` — square, and never a button

## Content

- `.lrow[.tall][.on][.unread][.tap][.is-disabled]` > `.ic` + `.nm`/`.sub` +
  `.flag` | `.tick` | `.new[.bad]`
- `.money[.warn|.credit|.nil|.is-loading][.total]` > `span`(+`small`) + `b`
- `.steps` > `.sl[.done|.now|.wait|.bad]` > `i` + `b`/`small`
- `.tip[.ok|.warn|.bad]` > `.b` + `.tx` (+ `.act`)
- `.toast[.ok|.bad]` > `.ic` + `b`/`span`
- `.bays` > `div` > `i.free|.busy|.off` + `b`
- `.plot` > svg + `.pin` + `.me` + `.coord` + `.scalebar`>`i`
- `.pin[.warn|.off|.sel]` > `img[data-logo=mark]` + `svg.xh` + `.stem` + `.cnt` —
  put **both** in the markup; the stylesheet shows the emblem on paper and the
  crosshair on night stock. Never recolour the mark.
- `.avatar[.lg][.tap][.is-disabled]` (+ `.cam`)
- `.empty` > `.art` + `h4` + `p` + one action · `.skel`

## Type

- Words: `.t-h1` `.t-h2` `.t-h3` `.t-name` `.t-body` `.t-note`
- Figures: `.f-mega` `.f-lead` `.f-board` `.f-row` `.f-sm` (+ `.u` for the unit)
- Labels: `.lab` `.lab-i` `.lab-sm` `.lab-lg` · `.num` for tabular
- Role tints: `.is-money` `.is-ready` `.is-stop` `.is-caution` `.is-off` `.is-mute`
  (`.is-live` is kept as an alias of `.is-ready`)

## Four traps named by the design-systems agent

- **Green-700 on paper is olive, not the brand green.** It is correct and it
  passes at 5.08:1. Do not brighten it. If a screen needs the brand green, put
  the figure inside a `.field` and let it be navy-on-green.
- **`.has-act` is easy to forget.** If your screen has a `.btn-act` or a
  `.field`, its `.screen` needs `.has-act`.
- **`.f-mega` is 118px and sized for two or three glyphs.** Four belong at
  `.f-lead`. Check it in the fallback face, not only in Archivo.
- **Do not fill a selected row.** `.lrow.on` is a 3px ink rule and a tick. A
  filled row is a box, and this direction has no boxes.
