# The prototypes

These two files are the **specification** for the driver app and the console.
Every flow, state and figure in them was reconciled against the database and
against each other, and a QA pass through them found real defects. Nothing in
the build redesigns them; the work is to build them for real, and to build the
half a prototype cannot have — what happens when things fail.

| File | What it is |
|---|---|
| `spero-c.html` | SPERO Charge, the driver app. 21 screens in four groups: launch & account (01–03c), find & choose (04–07), the charge (08–10), money & manage (11–16). |
| `spero-control.html` | SPERO Control, the staff console. 7 destinations, switchable between all 6 roles. |
| `DIRECTION-D.md` | Direction D, "Daylight Instrument" — the visual law. Paper ground, navy ink, one orange field per screen, money as ink with a mono unit. |
| `BRIEF-D.md` | The brief the direction answers. |
| `CONTRACT.md` | What the screens promise the database, and the database them. |

Open either HTML file in a browser. They are self-contained and carry their own
reasoning: each screen has a "why" block stating the decision behind it.

**The data in them is hardcoded.** They are drawings of the product, not the
product. The real figures live in Supabase `dokfpgixjmjytqikpzhj`, and
`scripts/verify.sql` asserts them.

`parts/` holds the sources, `build2.py` and `adm2-build.py` assemble them, and
`check.js` / `adm2-check.js` check the result. They are kept so a screen can be
corrected rather than re-drawn.
