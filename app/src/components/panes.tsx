import Svg, { Circle, Defs, G, Path, Pattern, Rect, Text as SvgText } from 'react-native-svg';

import { useFigureInk } from '@/components/act';
import { useTokens } from '@/hooks/use-theme';
import { faces } from '@/theme';

/**
 * THE THREE DRAWN PANES of first run.
 *
 * Flat vector, original to SPERO, in the same language as the map plot and the
 * scan viewfinder: a hairline grid, white plates, ink strokes, mono labels. No
 * photograph of a charger we do not own, and no manufacturer's artwork
 * anywhere near them.
 *
 * Every figure on them is read from the thing it describes — the free-bay
 * counts on pane 1 come from `v_site_availability`, the whole receipt on
 * pane 3 is computed from the published tariff — so onboarding cannot promise
 * a number the rest of the app disagrees with.
 */

const W = 332;
const H = 300;

/** The example charge pane 3 draws. The kWh is illustrative and labelled as a
 *  figure in its own right; every cedi beside it is computed from the live
 *  tariff, which is the part onboarding must not contradict. */
export const EXAMPLE_KWH = 24.8;

function Grid({ id, rule }: { id: string; rule: string }) {
  return (
    <>
      <Defs>
        <Pattern id={id} width={20} height={20} patternUnits="userSpaceOnUse">
          <Path d="M20 0H0V20" fill="none" stroke={rule} strokeWidth={1} />
        </Pattern>
      </Defs>
      <Rect width={W} height={H} fill={`url(#${id})`} />
    </>
  );
}

/** The map's own instrument, drawn in ink so it reads on either stock. The
 *  emblem is NOT used here: at this size its dome would be illegible on night
 *  stock, and the mark is never redrawn. */
function Crosshair({ x, y, ink }: { x: number; y: number; ink: string }) {
  return (
    <>
      <G stroke={ink} strokeWidth={1.5} fill="none">
        <Circle cx={x} cy={y} r={7} />
        <Path d={`M${x} ${y - 14}v5M${x} ${y + 14}v-5M${x - 14} ${y}h5M${x + 14} ${y}h-5`} />
      </G>
      <Circle cx={x} cy={y} r={2.2} fill={ink} />
    </>
  );
}

/** 01 · THE SURVEY — what the map is, with the real free counts on it. */
export function PaneSurvey({ free }: { free: (number | null)[] }) {
  const t = useTokens();
  const at: [number, number][] = [
    [84, 96],
    [232, 78],
    [150, 214],
  ];

  return (
    <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`}>
      <Grid id="pane-survey" rule={t.rule} />
      {/* the blocks the roads run between */}
      <G fill={t['paper-hi']} stroke={t.rule} strokeWidth={1}>
        <Rect x={30} y={134} width={74} height={46} />
        <Rect x={196} y={126} width={98} height={40} />
        <Rect x={54} y={240} width={86} height={34} />
        <Rect x={214} y={222} width={68} height={52} />
      </G>
      {/* the arterials, then the minor roads at rule strength */}
      <G fill="none" stroke={t['rule-2']} strokeWidth={1.6} strokeLinecap="square">
        <Path d="M-6 118 C 90 104 212 128 338 110" />
        <Path d="M118 -6 L146 306" />
        <Path d="M-6 196 C 96 186 206 206 338 190" />
      </G>
      <G fill="none" stroke={t.rule} strokeWidth={1}>
        <Path d="M252 -6 L276 306" />
        <Path d="M-6 258 C 100 250 220 266 338 254" />
      </G>
      {at.map(([x, y], i) => (
        <G key={i}>
          <Crosshair x={x} y={y} ink={t.ink} />
          <SvgText
            x={x + 20}
            y={y + 4}
            fill={t.ink}
            fontFamily={faces.mono}
            fontSize={13}
            fontWeight="700"
          >
            {free[i] == null ? '—' : String(free[i])}
          </SvgText>
        </G>
      ))}
      {/* where the driver is */}
      <Circle cx={186} cy={156} r={6} fill={t.ink} />
      <Circle cx={186} cy={156} r={10} fill="none" stroke={t['paper-lo']} strokeWidth={3} />
      <SvgText
        x={12}
        y={290}
        fill={t['ink-3']}
        fontFamily={faces.mono}
        fontSize={9}
        fontWeight="600"
        letterSpacing={1.7}
      >
        AIRPORT CITY
      </SvgText>
      <G fill="none" stroke={t['rule-2']} strokeWidth={1}>
        <Path d="M288 288h32v-4" />
      </G>
      <SvgText
        x={252}
        y={284}
        fill={t['ink-3']}
        fontFamily={faces.mono}
        fontSize={9}
        fontWeight="600"
        letterSpacing={1.7}
      >
        1 KM
      </SvgText>
    </Svg>
  );
}

/** A seeded generator, so the drawn code is the same drawing every run. */
function seedrnd(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

function Finder({ x, y, ink, plate }: { x: number; y: number; ink: string; plate: string }) {
  return (
    <>
      <Rect x={x} y={y} width={15} height={15} fill={ink} />
      <Rect x={x + 3} y={y + 3} width={9} height={9} fill={plate} />
      <Rect x={x + 6} y={y + 6} width={3} height={3} fill={ink} />
    </>
  );
}

/** 02 · THE UNIT — the thing a driver walks up to, with its printed code. */
export function PaneUnit({ code = 'SPR-ACC-01' }: { code?: string }) {
  const t = useTokens();
  const r = seedrnd(24091412);
  const mods: { x: number; y: number }[] = [];
  for (let y = 0; y < 9; y += 1) {
    for (let x = 0; x < 9; x += 1) {
      const corner = (x < 3 && y < 3) || (x > 5 && y < 3) || (x < 3 && y > 5);
      const on = r() > 0.5;
      if (!corner && on) mods.push({ x: 146 + x * 5, y: 90 + y * 5 });
    }
  }

  return (
    <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`}>
      <Grid id="pane-unit" rule={t.rule} />
      {/* the cabinet */}
      <Rect
        x={112}
        y={34}
        width={108}
        height={212}
        fill={t['paper-hi']}
        stroke={t.ink}
        strokeWidth={1.5}
      />
      <Path d="M112 68h108" stroke={t['rule-2']} strokeWidth={1} />
      <SvgText
        x={166}
        y={58}
        textAnchor="middle"
        fill={t['ink-3']}
        fontFamily={faces.mono}
        fontSize={9}
        fontWeight="600"
        letterSpacing={2}
      >
        SPERO
      </SvgText>
      {/* the code sticker */}
      <Rect
        x={140}
        y={84}
        width={52}
        height={52}
        fill={t['paper-hi']}
        stroke={t['rule-2']}
        strokeWidth={1}
      />
      {mods.map((m, i) => (
        <Rect key={i} x={m.x} y={m.y} width={5} height={5} fill={t.ink} />
      ))}
      <Finder x={141} y={85} ink={t.ink} plate={t['paper-hi']} />
      <Finder x={176} y={85} ink={t.ink} plate={t['paper-hi']} />
      <Finder x={141} y={120} ink={t.ink} plate={t['paper-hi']} />
      <SvgText
        x={166}
        y={154}
        textAnchor="middle"
        fill={t.ink}
        fontFamily={faces.mono}
        fontSize={10}
        fontWeight="600"
        letterSpacing={1.2}
      >
        {code}
      </SvgText>
      <Rect
        x={138}
        y={172}
        width={56}
        height={16}
        fill={t['paper-lo']}
        stroke={t['rule-2']}
        strokeWidth={1}
      />
      {/* the cable, and the gun at the end of it */}
      <Path d="M194 180 C 236 184 258 202 262 228" fill="none" stroke={t.ink} strokeWidth={3} />
      <Rect
        x={252}
        y={228}
        width={20}
        height={26}
        fill={t['paper-hi']}
        stroke={t.ink}
        strokeWidth={1.5}
      />
      <Path d="M258 234v6M266 234v6" stroke={t.ink} strokeWidth={2} />
      {/* the ground, hatched */}
      <Path d="M-6 268h344" stroke={t['rule-2']} strokeWidth={1.2} />
      <G stroke={t.rule} strokeWidth={1}>
        {Array.from({ length: 17 }, (_, i) => (
          <Path key={i} d={`M${-4 + i * 21} 282 l10 -12`} />
        ))}
      </G>
    </Svg>
  );
}

/** 03 · THE RECEIPT — the whole bill, drawn from the published tariff. The only
 *  orange mark in first run, and it is a money figure on a white plate. */
export function PaneReceipt({
  kwh,
  perKwh,
  fee,
}: {
  kwh: number;
  perKwh: number | null;
  fee: number | null;
}) {
  const t = useTokens();
  const money = useFigureInk();
  const energy = perKwh == null ? null : kwh * perKwh;
  const total = energy == null || fee == null ? null : energy + fee;
  const fig = (n: number | null) => (n == null ? '—' : n.toFixed(2));

  /* the torn foot runs right to left, back to the slip's own left edge:
     24 steps of 8 px across the 192 px the slip is wide */
  const zig = Array.from({ length: 24 }, (_, i) => `l-8 ${i % 2 ? 6 : -6}`).join(' ');

  return (
    <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`}>
      <Grid id="pane-receipt" rule={t.rule} />
      <Path
        d={`M70 18 H262 V258 ${zig} Z`}
        fill={t['paper-hi']}
        stroke={t['rule-2']}
        strokeWidth={1.5}
      />
      <SvgText
        x={166}
        y={46}
        textAnchor="middle"
        fill={t['ink-3']}
        fontFamily={faces.mono}
        fontSize={9}
        fontWeight="600"
        letterSpacing={2.2}
      >
        SPERO CHARGE
      </SvgText>
      <Path d="M88 60h156" stroke={t.rule} strokeWidth={1} />

      <SvgText
        x={88}
        y={88}
        fill={t['ink-3']}
        fontFamily={faces.mono}
        fontSize={9}
        fontWeight="600"
        letterSpacing={1.6}
      >
        ENERGY
      </SvgText>
      <SvgText
        x={244}
        y={88}
        textAnchor="end"
        fill={t.ink}
        fontFamily={faces.mono}
        fontSize={14}
        fontWeight="500"
      >
        {fig(energy)}
      </SvgText>
      <SvgText
        x={88}
        y={104}
        fill={t['ink-3']}
        fontFamily={faces.mono}
        fontSize={9}
        fontWeight="500"
        letterSpacing={1.2}
      >
        {`${kwh} KWH × ${fig(perKwh)}`}
      </SvgText>

      <SvgText
        x={88}
        y={136}
        fill={t['ink-3']}
        fontFamily={faces.mono}
        fontSize={9}
        fontWeight="600"
        letterSpacing={1.6}
      >
        SESSION FEE
      </SvgText>
      <SvgText
        x={244}
        y={136}
        textAnchor="end"
        fill={t.ink}
        fontFamily={faces.mono}
        fontSize={14}
        fontWeight="500"
      >
        {fig(fee)}
      </SvgText>

      <Path d="M88 154h156" stroke={t.ink} strokeWidth={2} />
      <SvgText
        x={88}
        y={184}
        fill={t.ink}
        fontFamily={faces.mono}
        fontSize={10}
        fontWeight="700"
        letterSpacing={1.6}
      >
        TOTAL
      </SvgText>
      <SvgText
        x={244}
        y={188}
        textAnchor="end"
        fill={money}
        fontFamily={faces.mono}
        fontSize={24}
        fontWeight="700"
      >
        {fig(total)}
      </SvgText>
      <SvgText
        x={244}
        y={206}
        textAnchor="end"
        fill={t['ink-3']}
        fontFamily={faces.mono}
        fontSize={9}
        fontWeight="600"
        letterSpacing={1.6}
      >
        GHS
      </SvgText>
      <Path d="M88 222h156" stroke={t.rule} strokeWidth={1} />
      <SvgText
        x={88}
        y={244}
        fill={t['ink-3']}
        fontFamily={faces.mono}
        fontSize={9}
        fontWeight="600"
        letterSpacing={1.4}
      >
        MTN MOMO
      </SvgText>
    </Svg>
  );
}
