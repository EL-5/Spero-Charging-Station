/**
 * SPERO Charge — GENERATED FROM design-system/tokens.json. DO NOT EDIT.
 * Run `python3 design-system/build.py` after changing the source, and
 * `python3 design-system/check.py` to prove the two outputs still agree.
 */

export const ramps = {
  stock: {"0": "#FFFFFF", "50": "#F6F4F0", "100": "#EDEAE3", "200": "#D6D7D8", "300": "#B1B5BE"},
  night: {"0": "#05090F", "50": "#0A111E", "100": "#141D2D", "200": "#253044", "300": "#3E4A61", "400": "#5A6E92"},
  ink: {"50": "#EEF1F7", "100": "#DAE1ED", "200": "#B6C2D9", "300": "#9AA6BC", "400": "#67748F", "500": "#51628A", "600": "#2B4A7E", "700": "#183870", "800": "#0F2348", "900": "#0A1628"},
  nink: {"0": "#F7F5F1", "100": "#DCD8D0", "200": "#A7B4CB", "300": "#5A6E92"},
  sun: {"50": "#FDF1E2", "100": "#FCE8CE", "200": "#F9CF9B", "300": "#F6A33C", "400": "#F09000", "500": "#E88000", "600": "#D47600", "700": "#A85A00", "800": "#6B3A00", "900": "#452600"},
  grass: {"50": "#F1F8E3", "100": "#E4F3CE", "200": "#C9E79D", "300": "#96D341", "400": "#82C62B", "500": "#70B818", "600": "#64A414", "700": "#46740E", "800": "#2F4F08", "900": "#1C3105"},
  red: {"50": "#FDEEEB", "100": "#F8DED9", "300": "#FF7A66", "500": "#F05437", "700": "#C02718", "900": "#7F1709"},
  yellow: {"100": "#FDF2CC", "300": "#FBE08A", "500": "#F5C518", "800": "#6F5300"},
  grey: {"200": "#D5D7DA", "400": "#9AA0A8", "600": "#5F6670", "800": "#3A3F47"},
} as const;

/** Theme-locked in BOTH themes: a painted sign does not change colour
 *  when the sun goes down. Never put these behind a theme switch. */
export const fields = {
  "on-field": "#0F2348",
  "field-sun": "#E88000",
  "field-sun-press": "#D47600",
  "field-grass": "#70B818",
  "field-grass-press": "#64A414",
  "field-caution": "#F5C518",
  "field-plate": "#FFFFFF",
  "field-rule": "rgba(15,35,72,.30)",
} as const;

export const paper = {
  "paper": "#F6F4F0",
  "paper-hi": "#FFFFFF",
  "paper-lo": "#EDEAE3",
  "paper-over": "#FFFFFF",
  "rule": "#D6D7D8",
  "rule-2": "#67748F",
  "ink": "#0F2348",
  "ink-2": "#183870",
  "ink-3": "#51628A",
  "ink-dis": "#67748F",
  "money": "#A85A00",
  "ready": "#46740E",
  "stop-fig": "#C02718",
  "caution-fig": "#6F5300",
  "off": "#5F6670",
  "stop": "#C02718",
  "on-stop": "#FFFFFF",
  "focus": "#A85A00",
} as const;

export const night = {
  "paper": "#0A111E",
  "paper-hi": "#141D2D",
  "paper-lo": "#05090F",
  "paper-over": "#141D2D",
  "rule": "#253044",
  "rule-2": "#5A6E92",
  "ink": "#F7F5F1",
  "ink-2": "#DCD8D0",
  "ink-3": "#A7B4CB",
  "ink-dis": "#5A6E92",
  "money": "#E88000",
  "ready": "#70B818",
  "stop-fig": "#FF7A66",
  "caution-fig": "#F5C518",
  "off": "#9AA0A8",
  "stop": "#FF7A66",
  "on-stop": "#05090F",
  "focus": "#E88000",
} as const;

export type Scheme = 'paper' | 'night';
export const schemes = { paper, night } as const;

export const space = {"1": 4, "2": 8, "3": 12, "4": 16, "5": 20, "6": 24, "8": 32, "10": 40, "12": 48, "16": 64, "gutter": 20} as const;
export const radius = {"r-0": 0, "r-tap": 999} as const;
/** The floor, whatever the visual size. Measured, not eyeballed. */
export const TAP = 44;
export const motion = {"press": 120, "state": 180, "sheet": 240, "screen": 320, "sweep": 900, "ease": "cubic-bezier(.2,.8,.2,1)"} as const;

export const faces = {
  display: "Archivo",
  mono: "Azeret Mono",
} as const;

/** Every figure that changes is tabular. A kWh value that reflows as it
 *  ticks is a defect, so this is set on the style and not left to a
 *  component to remember. */
const TABULAR = { fontVariant: ['tabular-nums'] as const };

export const type = {
  words: {
    h1: { fontFamily: faces.display, fontWeight: '800', fontSize: 32, lineHeight: 32.0, letterSpacing: -1.12, inkToken: 'ink' },
    h2: { fontFamily: faces.display, fontWeight: '700', fontSize: 22, lineHeight: 24.2, letterSpacing: -0.55, inkToken: 'ink' },
    h3: { fontFamily: faces.display, fontWeight: '700', fontSize: 17, lineHeight: 21.25, letterSpacing: -0.255, inkToken: 'ink' },
    name: { fontFamily: faces.display, fontWeight: '700', fontSize: 19, lineHeight: 21.85, letterSpacing: -0.38, inkToken: 'ink' },
    body: { fontFamily: faces.display, fontWeight: '400', fontSize: 15, lineHeight: 22.5, inkToken: 'ink-2' },
    note: { fontFamily: faces.display, fontWeight: '400', fontSize: 13, lineHeight: 19.5, inkToken: 'ink-3' },
  },
  figures: {
    mega: { fontFamily: faces.mono, fontWeight: '700', fontSize: 118, lineHeight: 94.4, letterSpacing: -5.9, ...TABULAR },
    mega_unit: { fontFamily: faces.mono, fontWeight: '700', fontSize: 28, ...TABULAR },
    lead: { fontFamily: faces.mono, fontWeight: '700', fontSize: 38, lineHeight: 38.0, letterSpacing: -1.14, ...TABULAR },
    lead_unit: { fontFamily: faces.mono, fontWeight: '600', fontSize: 16, ...TABULAR },
    board: { fontFamily: faces.mono, fontWeight: '700', fontSize: 26, lineHeight: 26.0, letterSpacing: -0.78, ...TABULAR },
    board_unit: { fontFamily: faces.mono, fontWeight: '600', fontSize: 13, ...TABULAR },
    row: { fontFamily: faces.mono, fontWeight: '500', fontSize: 15, lineHeight: 16.5, letterSpacing: -0.075, ...TABULAR },
    row_unit: { fontFamily: faces.mono, fontWeight: '500', fontSize: 11, ...TABULAR },
    sm: { fontFamily: faces.mono, fontWeight: '400', fontSize: 12.5, lineHeight: 16.25, letterSpacing: 0.25, ...TABULAR, inkToken: 'ink-3' },
  },
  labels: {
    lab: { fontFamily: faces.mono, fontWeight: '600', fontSize: 10.5, letterSpacing: 1.785, ...TABULAR, inkToken: 'ink-3' },
    lab_i: { fontFamily: faces.mono, fontWeight: '600', fontSize: 10.5, letterSpacing: 1.785, ...TABULAR, inkToken: 'ink' },
    lab_sm: { fontFamily: faces.mono, fontWeight: '600', fontSize: 9.5, letterSpacing: 1.52, ...TABULAR, inkToken: 'ink-3' },
    lab_lg: { fontFamily: faces.mono, fontWeight: '600', fontSize: 13, letterSpacing: 2.6, ...TABULAR, inkToken: 'ink' },
    btn_sub: { fontFamily: faces.mono, fontWeight: '500', fontSize: 11, letterSpacing: 1.1, ...TABULAR, inkToken: 'ink' },
  },
} as const;

/** Resolve an ink token name against a scheme. Screens never reach into
 *  a ramp: they ask for a role. */
export function ink(scheme: Scheme, token: string): string {
  const s = schemes[scheme] as Record<string, string>;
  const v = s[token];
  if (!v) throw new Error(`no token '${token}' in scheme '${scheme}'`);
  return v;
}
