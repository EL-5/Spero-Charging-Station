#!/usr/bin/env python3
"""
check.py — the drift check, and the colour law as arithmetic.

Four things, and the second is the one worth having:

  1. DRIFT. Regenerate both outputs and compare them with what is on disk. A
     hand-edited dist/ file fails here, which is what stops the Expo app and the
     console quietly diverging.

  2. CONTRAST, COMPUTED. tokens.json claims "navy on orange is 5.55:1". This
     computes it from the hexes with the WCAG 2.1 formula and fails if the claim
     is wrong or the ratio is below its floor. In the prototype those figures
     were comments; here they are tests, so a colour change that breaks
     legibility cannot be committed quietly.

  3. THE FAILURES THAT MUST STAY FAILURES. White on orange is 2.79:1 and white
     on green 2.45:1 — that is WHY --on-field exists and why no white-on-brand
     token does. A change that made either of those pass would mean somebody had
     lightened the brand, so they are asserted to FAIL.

  4. THE LAWS. Only two radii. Every space a multiple of 4. The field colours
     and their ink identical in both themes. No white-on-brand token anywhere.
     A tap floor of 44.

    python3 check.py            # exits 0 or 1, and says which
    python3 check.py --verbose  # every computed ratio
"""

from __future__ import annotations

import argparse
import json
import pathlib
import subprocess
import sys

HERE = pathlib.Path(__file__).resolve().parent
PASS: list[str] = []
FAIL: list[str] = []


def ok(msg: str) -> None:
    PASS.append(msg)
    print(f"  PASS  {msg}")


def bad(msg: str) -> None:
    FAIL.append(msg)
    print(f"  FAIL  {msg}")


# ────────────────────────── WCAG 2.1 contrast ──────────────────────────────

def srgb(c: float) -> float:
    c /= 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def luminance(hex_colour: str) -> float:
    h = hex_colour.lstrip("#")
    if len(h) == 3:
        h = "".join(ch * 2 for ch in h)
    r, g, b = (int(h[i:i + 2], 16) for i in (0, 2, 4))
    return 0.2126 * srgb(r) + 0.7152 * srgb(g) + 0.0722 * srgb(b)


def contrast(fg: str, bg: str) -> float:
    a, b = luminance(fg), luminance(bg)
    hi, lo = max(a, b), min(a, b)
    return (hi + 0.05) / (lo + 0.05)


# ───────────────────────────── resolving refs ──────────────────────────────

def lookup(t: dict, path: str) -> str:
    """Accept a literal hex, `ramps.sun.500`, `fields.on-field`, or
    `paper.ink` / `night.money` meaning a theme's semantic token."""
    if path.startswith("#"):
        return path
    parts = path.split(".")
    if parts[0] == "ramps":
        return t["ramps"][parts[1]][parts[2]]
    if parts[0] == "fields":
        return lookup(t, t["fields"][parts[1]])
    # `night` is BOTH a theme and a ramp, so disambiguate by which one actually
    # holds the key: night.ink is a theme token, night.50 is a ramp step.
    if parts[0] in t["themes"] and parts[1] in t["themes"][parts[0]]:
        return lookup(t, t["themes"][parts[0]][parts[1]])
    if parts[0] in t["ramps"] and parts[1] in t["ramps"][parts[0]]:
        return t["ramps"][parts[0]][parts[1]]
    raise KeyError(f"cannot resolve {path!r}")


# ─────────────────────────────── the checks ────────────────────────────────

def check_drift(verbose: bool) -> None:
    before = {}
    for name in ("tokens.css", "theme.ts"):
        p = HERE / "dist" / name
        before[name] = p.read_text(encoding="utf-8") if p.exists() else None

    r = subprocess.run([sys.executable, str(HERE / "build.py")],
                       capture_output=True, text=True, cwd=HERE)
    if r.returncode != 0:
        bad(f"build.py failed: {r.stderr.strip()[:200]}")
        return

    drifted = [n for n in before
               if before[n] != (HERE / "dist" / n).read_text(encoding="utf-8")]
    if drifted:
        bad(f"{', '.join(drifted)} differed from what tokens.json generates — "
            "either dist/ was hand-edited or build.py was not re-run")
    else:
        ok("both outputs are exactly what tokens.json generates")

    # The app's copy. If this drifts, the phone and the console are running
    # different design systems, which is exactly the failure the generator exists
    # to prevent — so it is a failure here, not a note.
    app = HERE.parent / "app" / "src" / "theme.ts"
    if not app.exists():
        bad("app/src/theme.ts is missing — run build.py")
    elif app.read_text(encoding="utf-8") != (HERE / "dist" / "theme.ts").read_text(encoding="utf-8"):
        bad("app/src/theme.ts differs from dist/theme.ts — the app was hand-edited")
    else:
        ok("app/src/theme.ts is byte-identical to dist/theme.ts")


def check_contrast(t: dict, verbose: bool) -> None:
    worst = None
    for c in t["contrast"]:
        fg, bg = lookup(t, c["fg"]), lookup(t, c["bg"])
        got = contrast(fg, bg)
        if abs(got - c["claim"]) > 0.05:
            bad(f"{c['fg']} on {c['bg']} is {got:.2f}:1, tokens.json claims "
                f"{c['claim']}:1 — {c['why']}")
            continue
        if got < c["min"]:
            bad(f"{c['fg']} on {c['bg']} is {got:.2f}:1, below its {c['min']}:1 "
                f"floor — {c['why']}")
            continue
        if verbose:
            print(f"        {got:6.2f}:1  {c['fg']} on {c['bg']}  — {c['why']}")
        if worst is None or got < worst[0]:
            worst = (got, c["why"])
    if not FAIL:
        ok(f"all {len(t['contrast'])} contrast claims computed and hold "
           f"(worst: {worst[0]:.2f}:1 — {worst[1]})")


def check_must_fail(t: dict, verbose: bool) -> None:
    for c in t["must_fail"]:
        fg, bg = lookup(t, c["fg"]), lookup(t, c["bg"])
        got = contrast(fg, bg)
        if abs(got - c["claim"]) > 0.05:
            bad(f"{c['fg']} on {c['bg']} is {got:.2f}:1, expected {c['claim']}:1")
        elif got >= 4.5:
            bad(f"{c['fg']} on {c['bg']} now PASSES at {got:.2f}:1 — somebody has "
                f"lightened the brand. {c['why']}")
        elif verbose:
            print(f"        {got:6.2f}:1  {c['fg']} on {c['bg']}  (must fail) — {c['why']}")
    if not any("PASSES" in f for f in FAIL):
        ok(f"all {len(t['must_fail'])} forbidden combinations still fail, which is "
           "why --on-field exists")


def check_laws(t: dict, verbose: bool) -> None:
    if set(t["radius"]) != {"r-0", "r-tap"}:
        bad(f"radius has {sorted(t['radius'])} — only r-0 and r-tap may exist, "
            "because round means tappable")
    else:
        ok("two radii only: round means tappable")

    off = [f"{k}={v}" for k, v in t["space"].items() if v % 4]
    if off:
        bad(f"space off the 4px rule: {', '.join(off)}")
    else:
        ok(f"every one of the {len(t['space'])} space steps is a multiple of 4")

    if t["tap"] < 44:
        bad(f"the tap floor is {t['tap']}px, below 44")
    else:
        ok(f"tap floor {t['tap']}px")

    # the field set must not be reachable through a theme
    leaked = [k for k in t["fields"]
              if not k.startswith("$")
              and (k in t["themes"]["paper"] or k in t["themes"]["night"])]
    if leaked:
        bad(f"field token(s) {leaked} also defined per-theme — a field does not "
            "change between day and night")
    else:
        ok("no field colour is theme-swapped")

    # nothing anywhere may letter white on a brand fill
    white_on_brand = [k for k, v in t["fields"].items()
                      if k.startswith("on-") and lookup(t, v).upper() in
                      ("#FFFFFF", "#FFF")]
    if white_on_brand:
        bad(f"{white_on_brand} letters white on a brand fill")
    else:
        ok("there is no white-on-brand token to reach for")

    # no elevation, in either theme
    if any("shadow" in k or "elev" in k for k in
           list(t["themes"]["paper"]) + list(t["themes"]["night"])):
        bad("an elevation token exists — depth is size, space and the ruling system")
    else:
        ok("no elevation token, in either theme")


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--verbose", "-v", action="store_true")
    a = ap.parse_args()

    t = json.loads((HERE / "tokens.json").read_text(encoding="utf-8"))

    print("design system")
    check_drift(a.verbose)
    check_contrast(t, a.verbose)
    check_must_fail(t, a.verbose)
    check_laws(t, a.verbose)

    print(f"\n{len(PASS)} passed, {len(FAIL)} failed")
    return 1 if FAIL else 0


if __name__ == "__main__":
    sys.exit(main())
