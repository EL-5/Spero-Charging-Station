#!/usr/bin/env python3
"""
build.py — one token source, two consumers.

    tokens.json ──┬──▶ dist/theme.ts      the Expo app imports this
                  └──▶ dist/tokens.css    the console imports this

Neither output is ever edited by hand. check.py regenerates both and fails if
what is on disk differs, so a colour cannot be changed in one product and not
the other — which is the single most likely way a driver and an operator end up
looking at different products.

    python3 build.py            # write dist/
    python3 build.py --stdout   # print, write nothing
"""

from __future__ import annotations

import argparse
import json
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
SRC = HERE / "tokens.json"
DIST = HERE / "dist"
# The Expo bundler will not reach outside the app root, so the app gets its own
# copy of the SAME generated file. check.py asserts the two are byte-identical,
# which is what keeps "one source of truth" true rather than aspirational.
APP_THEME = HERE.parent / "app" / "src" / "theme.ts"

BANNER = (
    "SPERO Charge — GENERATED FROM design-system/tokens.json. DO NOT EDIT.\n"
    "Run `python3 design-system/build.py` after changing the source, and\n"
    "`python3 design-system/check.py` to prove the two outputs still agree."
)


# ───────────────────────────── resolving refs ──────────────────────────────

def resolve(tokens: dict, ref: str) -> str:
    """A token value is either a literal or `ramp.step`. Nothing types a hex
    twice, which is what makes one change one edit."""
    if not isinstance(ref, str):
        return ref
    if ref.startswith("#") or ref.startswith("rgba") or ref.startswith("cubic"):
        return ref
    if "." not in ref:
        return ref
    ramp, step = ref.split(".", 1)
    try:
        return tokens["ramps"][ramp][step]
    except KeyError:
        raise KeyError(f"token {ref!r} does not resolve to a ramp step") from None


def theme_values(tokens: dict, name: str) -> dict:
    return {
        k: resolve(tokens, v)
        for k, v in tokens["themes"][name].items()
        if not k.startswith("$")
    }


def field_values(tokens: dict) -> dict:
    return {
        k: resolve(tokens, v)
        for k, v in tokens["fields"].items()
        if not k.startswith("$")
    }


# ──────────────────────────────── the CSS ──────────────────────────────────

def build_css(t: dict) -> str:
    out: list[str] = []
    w = out.append
    w("/* " + "═" * 74)
    for line in BANNER.splitlines():
        w("   " + line)
    w("   " + "═" * 74 + " */\n")

    w(":root{")
    w("  /* ramps — fixed values, never theme-swapped */")
    for ramp, steps in t["ramps"].items():
        w("  " + " ".join(f"--{ramp}-{k}:{v};" for k, v in steps.items()))
    w("")
    w("  /* space · the 4px rule binds every padding, margin, gap and tap box */")
    w("  " + " ".join(
        f"--s-{k}:{v}px;" for k, v in t["space"].items() if k != "gutter"))
    w(f"  --gutter:{t['space']['gutter']}px;")
    w("  " + " ".join(f"--{k}:{v}px;" for k, v in t["radius"].items())
      + f"  /* the whole radius system: round means tappable */")
    w(f"  --tap:{t['tap']}px;")
    w("")
    w("  /* motion. There is no elevation token, in either theme: depth is size,")
    w("     space and the ruling system. */")
    w("  " + " ".join(f"--t-{k}:{v}ms;" for k, v in t["motion"].items() if k != "ease"))
    w(f"  --ease:{t['motion']['ease']};")
    w("")
    w(f"  --f-d:{','.join(q(f) for f in t['faces']['display'])};")
    w(f"  --f-m:{','.join(q(f) for f in t['faces']['mono'])};")
    w("}\n")

    w("/* theme · paper — the default, because the app is read outdoors */")
    w(':root,:root[data-app="light"],.t-paper{')
    for k, v in theme_values(t, "paper").items():
        w(f"  --{k}:{v};")
    w("  color-scheme:light;")
    w("}\n")

    w("/* theme · night — the same plate on dark stock, never an inversion */")
    w(':root[data-app="dark"],.t-panel{')
    for k, v in theme_values(t, "night").items():
        w(f"  --{k}:{v};")
    w("  color-scheme:dark;")
    w("}\n")

    w("/* fields — theme-locked, deliberately, in BOTH themes. A painted sign")
    w("   does not change colour when the sun goes down. */")
    w(':root,:root[data-app="light"],:root[data-app="dark"],.t-paper,.t-panel{')
    for k, v in field_values(t).items():
        w(f"  --{k}:{v};")
    w("}\n")

    w("/* type — words in Archivo, every figure and every label in Azeret Mono */")
    for name, s in t["type"]["words"].items():
        w(f".t-{name}{{font:{s['weight']} {s['size']}px/{s['line']} var(--f-d);"
          f"letter-spacing:{s['tracking']}em;color:var(--{s['ink']})}}")
    w("")
    figs = ",".join(f".f-{n}" for n in t["type"]["figures"])
    w(f"{figs}{{font-family:var(--f-m);font-variant-numeric:tabular-nums;"
      f'font-feature-settings:"tnum" 1;color:var(--ink);white-space:nowrap}}')
    for name, s in t["type"]["figures"].items():
        extra = f";color:var(--{s['ink']})" if s.get("ink") else ""
        w(f".f-{name}{{font-weight:{s['weight']};font-size:{s['size']}px;"
          f"line-height:{s['line']};letter-spacing:{s['tracking']}em{extra}}}")
    w("")
    w("/* the unit rides with the figure, never as an element a layout can orphan */")
    for name, s in t["type"]["figures"].items():
        u = s.get("unit")
        if u:
            w(f".f-{name} .u{{font:{u['weight']} {u['size']}px/1 var(--f-m)}}")
    w("")
    for name, s in t["type"]["labels"].items():
        w(f".{name}{{font:{s['weight']} {s['size']}px/1 var(--f-m);"
          f"letter-spacing:{s['tracking']}em;text-transform:uppercase;"
          f"color:var(--{s['ink']})}}")
    w("")
    w("/* role tints. These are the ONLY ways a figure is coloured. */")
    for role in ("money", "ready"):
        w(f".is-{role}{{color:var(--{role})}}")
    w(".is-stop{color:var(--stop-fig)}")
    w(".is-caution{color:var(--caution-fig)}")
    w(".is-off{color:var(--off)}")
    w(".is-mute{color:var(--ink-3)}")
    w('.num{font-variant-numeric:tabular-nums!important;font-feature-settings:"tnum" 1}')
    return "\n".join(out) + "\n"


def q(s: str) -> str:
    return f'"{s}"' if " " in s else s


# ───────────────────────────── the Expo theme ──────────────────────────────

def build_ts(t: dict) -> str:
    paper, night, fields = theme_values(t, "paper"), theme_values(t, "night"), field_values(t)

    def obj(d: dict, indent: int = 2) -> str:
        pad = " " * indent
        return "\n".join(f'{pad}"{k}": {json.dumps(v)},' for k, v in d.items())

    px = {k: v for k, v in t["space"].items()}
    out = [
        "/**", *[" * " + l for l in BANNER.splitlines()], " */", "",
        "export const ramps = {",
        *[f'  {r}: {json.dumps(s)},' for r, s in t["ramps"].items()],
        "} as const;", "",
        "/** Theme-locked in BOTH themes: a painted sign does not change colour",
        " *  when the sun goes down. Never put these behind a theme switch. */",
        "export const fields = {", obj(fields), "} as const;", "",
        "export const paper = {", obj(paper), "} as const;", "",
        "export const night = {", obj(night), "} as const;", "",
        "export type Scheme = 'paper' | 'night';",
        "export const schemes = { paper, night } as const;", "",
        f"export const space = {json.dumps(px)} as const;",
        f"export const radius = {json.dumps(t['radius'])} as const;",
        f"/** The floor, whatever the visual size. Measured, not eyeballed. */",
        f"export const TAP = {t['tap']};",
        f"export const motion = {json.dumps(t['motion'])} as const;", "",
        "export const faces = {",
        f"  display: {json.dumps(t['faces']['display'][0])},",
        f"  mono: {json.dumps(t['faces']['mono'][0])},",
        "} as const;", "",
        "/** Every figure that changes is tabular. A kWh value that reflows as it",
        " *  ticks is a defect, so this is set on the style and not left to a",
        " *  component to remember. */",
        "const TABULAR = { fontVariant: ['tabular-nums'] as const };", "",
        "export const type = {",
    ]

    for group, items in t["type"].items():
        if group.startswith("$"):
            continue
        out.append(f"  {group}: {{")
        for name, s in items.items():
            parts = [
                f"fontFamily: faces.{'mono' if group != 'words' else 'display'}",
                f"fontWeight: '{s['weight']}'",
                f"fontSize: {s['size']}",
            ]
            if s.get("line"):
                parts.append(f"lineHeight: {round(s['size'] * s['line'], 2)}")
            if s.get("tracking"):
                parts.append(f"letterSpacing: {round(s['size'] * s['tracking'], 3)}")
            if group != "words":
                parts.append("...TABULAR")
            if s.get("ink"):
                parts.append(f"inkToken: '{s['ink']}'")
            out.append(f"    {name.replace('-', '_')}: {{ {', '.join(parts)} }},")
            if s.get("unit"):
                u = s["unit"]
                out.append(
                    f"    {name.replace('-', '_')}_unit: {{ fontFamily: faces.mono, "
                    f"fontWeight: '{u['weight']}', fontSize: {u['size']}, ...TABULAR }},")
        out.append("  },")
    out += [
        "} as const;", "",
        "/** Resolve an ink token name against a scheme. Screens never reach into",
        " *  a ramp: they ask for a role. */",
        "export function ink(scheme: Scheme, token: string): string {",
        "  const s = schemes[scheme] as Record<string, string>;",
        "  const v = s[token];",
        "  if (!v) throw new Error(`no token '${token}' in scheme '${scheme}'`);",
        "  return v;",
        "}", "",
    ]
    return "\n".join(out)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--stdout", action="store_true", help="print, write nothing")
    a = ap.parse_args()

    t = json.loads(SRC.read_text(encoding="utf-8"))
    css, ts = build_css(t), build_ts(t)

    if a.stdout:
        print(css)
        print(ts)
        return 0

    DIST.mkdir(exist_ok=True)
    (DIST / "tokens.css").write_text(css, encoding="utf-8")
    (DIST / "theme.ts").write_text(ts, encoding="utf-8")
    APP_THEME.parent.mkdir(parents=True, exist_ok=True)
    APP_THEME.write_text(ts, encoding="utf-8")
    print(f"wrote dist/tokens.css ({len(css.splitlines())} lines), "
          f"dist/theme.ts and app/src/theme.ts ({len(ts.splitlines())} lines)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
