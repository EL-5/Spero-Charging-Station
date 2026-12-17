# Direction D — Daylight Instrument

The client has chosen **a blend of Direction A (Instrument) and Direction B
(Daylight)**. Direction C (Accra) is not being built. This file is the
synthesis, and it is the law the 21 screens are built from. Read it with
`/home/claude/spero2/BRIEF.md`, which still carries the brand source, the Ghana
facts and the fixed constraints.

Both proposals are on disk and both should be read before anything is written:
`/home/claude/spero2/dir-a.html` and `/home/claude/spero2/dir-b.html`.

## Why these two go together

They already agree on more than they disagree on. Both throw out cards,
shadows, gradients and glass. Both build hierarchy from type size and space
rather than from containers. Both set changing figures in monospace. Both
restore the orange the old design had dropped. They disagree on exactly two
things — **which ground is primary**, and **how loud the one coloured object is
allowed to be** — and the blend settles both.

| | A · Instrument | B · Daylight | **D takes** |
|---|---|---|---|
| Ground | near-black first | paper first | **Paper first.** This app is used outdoors in Accra. Dark is a real second theme, built from its own values, not an inversion |
| Figures | mono, enormous, one per screen | mono, enormous, one per screen | **Both agree.** Keep it |
| Words | mono everywhere | Archivo | **Archivo for words, mono for every figure and label.** A's all-mono reads as a terminal; B's split reads as a board |
| Grouping | hairlines and air | rules and bands, no cards | **Hairlines and air, with B's three-weight ruling system** |
| The live thing | a graduated scale with ticks and a datum | a filled orange field | **Both: the orange field, with A's graduated scale inside it** |
| Orange | the actuator *and* the money | one field per screen | **One orange fill per screen, and it is the live energy.** Money is ink with a mono unit label |
| Dial | replaced by a linear scale | replaced by a bar | **A's graduated linear scale**, horizontal on Home, vertical on Session |

## The law

1. **Paper is the ground.** Warm near-neutral, not white and not cream. Night is
   the same drawing on near-black stock, built from its own values — the orange
   field and the ink on it do not change between themes, because a painted sign
   does not change colour when the sun goes down.
2. **Navy #183870 is ink and structure.** It letters things, it rules things, it
   is never a button fill on paper.
3. **Orange #E88000 is energy in motion, and there is at most one orange fill on
   a screen.** It is the live session field and the one action that starts
   energy flowing. It is never white-lettered — navy ink on orange, always.
4. **Green #70B818 is ready.** Free bays, settled payments, completed sessions,
   passed checks. It is never the live reading and never a call to action. Below
   its 700 step it may not be used as text.
5. **Money is ink, not orange.** A figure gets its meaning from a mono unit
   label beside it, not from colour. This is the rule that keeps rule 3 true on
   a receipt, a wallet and a confirm screen — the exact place Direction A said
   its own system would strain.
6. **Hierarchy is size, weight and space. Colour carries state, never rank.**
   One figure per screen is set four to eight times the size of its neighbours;
   everything else sits in small tracked mono caps.
7. **No cards, no shadows, no gradients, no blur.** Grouping is a hairline, a
   rule, or air. Radius means tappable: pills and controls are round, nothing
   static has any radius.
8. **Every figure and every label is monospaced; words are Archivo.** Figures are
   tabular by construction, so nothing jitters as it ticks up.
9. **The graduated scale is the product's one signature device.** Minor and major
   ticks, a coloured datum at the charge limit, and the reading labelled at the
   head of the fill where a needle would be.

## Inherited, non-negotiable

From `BRIEF.md`: the logo is never altered and nothing sits behind it; 4.5:1 on
text and 3:1 on meaningful graphics, measured rather than estimated; 44 px tap
targets; both themes from the first line of CSS; every figure derived from the
one model in `parts/c-data.html` so no two screens can disagree about money,
energy or time.

## The 21 screens

They are already specified. The flows, content, states and copy are in
`/home/claude/spero2/../spero/UX-12.md` for twelve of them and in the v1 build
at `/home/claude/v1-reference/` for the rest. **The content is settled; only the
drawing is being redone.**

splash · onboard · auth · verify · profilesetup · home · map · station ·
navigate · charger · scan · starting · session · complete · wallet · history ·
receipt · garage · favorites · notifs · profile
