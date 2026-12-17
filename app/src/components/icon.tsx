import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useTokens } from '@/hooks/use-theme';

/**
 * The icon set, ported from the prototype unchanged: 24×24, 1.85 stroke, round
 * caps and joins. One weight, one grid — a set with two stroke widths in it
 * reads as two sets.
 *
 * Only `bolt` has a filled twin, because a running session needs a mark that
 * holds at 18px against a painted field.
 */

export type IconName = keyof typeof PATHS;

const PATHS = {
  home: ['M3.5 10.2 12 3.6l8.5 6.6V20a1 1 0 0 1-1 1h-5v-6h-5v6h-5a1 1 0 0 1-1-1v-9.8Z'],
  map: ['m9 4-6 2.5v14L9 18l6 2.5 6-2.5v-14L15 6.5 9 4Z', 'M9 4v14M15 6.5v14'],
  bolt: ['M13 2 4.5 13.5H11l-1 8.5 8.5-11.5H12l1-8.5Z'],
  list: [
    'M5 3h14v18l-2.3-1.6L14.4 21l-2.4-1.6L9.6 21l-2.3-1.6L5 21V3Z',
    'M9 8h6M9 12h6M9 16h3.5',
  ],
  user: ['M4.6 20.4c.7-3.6 3.5-5.8 7.4-5.8s6.7 2.2 7.4 5.8'],
  search: ['m16 16 4.5 4.5'],
  camera: [
    'M3 8.5a2 2 0 0 1 2-2h2.2l1.3-2h6.4l1.3 2H19a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8.5Z',
  ],
  bell: ['M6.5 10a5.5 5.5 0 1 1 11 0c0 4 1.5 5.5 1.5 5.5H5S6.5 14 6.5 10Z', 'M10.2 19a2 2 0 0 0 3.6 0'],
  nav: ['M21 3 3.5 10.3l7.6 2.6 2.6 7.6L21 3Z'],
  pin: ['M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z'],
  qr: ['M14 14h2.5v2.5H14zM19 14h1.5M14 19h2.5M19 18.5v2M19.5 21h1'],
  plug: ['M8.6 3v4.2M15.4 3v4.2', 'M6 7.2h12v3.1a6 6 0 0 1-12 0V7.2Z', 'M12 16.3V21'],
  card: ['M3 10h18M6.5 14.5H10'],
  car: [
    'M3.4 16.5h17.2v-4.1l-1.6-4.2a2 2 0 0 0-1.9-1.3H6.9a2 2 0 0 0-1.9 1.3l-1.6 4.2v4.1Z',
    'M3.6 12.4h16.8M4 16.5v2.2h2.6v-2.2M17.4 16.5v2.2H20v-2.2',
  ],
  heart: ['M12 20s-7.4-4.6-7.4-9.6A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.4 2.8C19.4 15.4 12 20 12 20Z'],
  chevR: ['m9.5 5 7 7-7 7'],
  chevL: ['m14.5 5-7 7 7 7'],
  chevD: ['m5 9.5 7 7 7-7'],
  x: ['M6 6l12 12M18 6 6 18'],
  check: ['m4.5 12.5 5 5 10-11'],
  plus: ['M12 5v14M5 12h14'],
  info: ['M12 11v5.4'],
  alert: ['M12 4.5 2.8 20h18.4L12 4.5Z', 'M12 10v4'],
  clock: ['M12 7.4V12l3.2 2'],
  shield: ['M12 3.2 5 6v5.6c0 4.3 3 7.4 7 9.2 4-1.8 7-4.9 7-9.2V6l-7-2.8Z', 'm9.2 12 2 2 3.6-3.8'],
  sun: ['M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.4 5.4 7 7M17 17l1.6 1.6M18.6 5.4 17 7M7 17l-1.6 1.6'],
  moon: ['M20.5 14.2A8.6 8.6 0 0 1 9.8 3.5a8.6 8.6 0 1 0 10.7 10.7Z'],
  up: ['M12 19.5V5M5.5 11 12 4.6 18.5 11'],
  share: ['M12 15.5V4M8 7.4 12 3.5l4 3.9', 'M5.5 13v6.5a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V13'],
  dl: ['M12 4v11.5M7.8 11.6 12 16l4.2-4.4', 'M5 19.5h14'],
} as const;

/** Shapes that are not paths, kept beside their path parts. */
const EXTRA: Partial<Record<IconName, 'searchRing' | 'cameraLens' | 'userBody' | 'cardBox' | 'infoRing' | 'clockRing' | 'batt'>> = {
  search: 'searchRing',
  camera: 'cameraLens',
  card: 'cardBox',
  info: 'infoRing',
  clock: 'clockRing',
};

export function Icon({
  name,
  size = 20,
  color,
  filled = false,
}: {
  name: IconName;
  size?: number;
  color?: string;
  filled?: boolean;
}) {
  const t = useTokens();
  const stroke = color ?? t.ink;
  const extra = EXTRA[name];

  if (filled && name === 'bolt') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path d={PATHS.bolt[0]} fill={stroke} />
      </Svg>
    );
  }

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {extra === 'searchRing' ? <Circle cx={11} cy={11} r={6.5} stroke={stroke} strokeWidth={1.85} /> : null}
      {extra === 'cameraLens' ? <Circle cx={12} cy={13} r={3.4} stroke={stroke} strokeWidth={1.85} /> : null}
      {extra === 'cardBox' ? (
        <Rect x={3} y={5.5} width={18} height={13} rx={2.4} stroke={stroke} strokeWidth={1.85} />
      ) : null}
      {extra === 'infoRing' || extra === 'clockRing' ? (
        <Circle cx={12} cy={12} r={8.6} stroke={stroke} strokeWidth={1.85} />
      ) : null}
      {name === 'pin' ? <Circle cx={12} cy={10} r={2.6} stroke={stroke} strokeWidth={1.85} /> : null}
      {name === 'user' ? <Circle cx={12} cy={8} r={3.6} stroke={stroke} strokeWidth={1.85} /> : null}
      {name === 'qr' ? (
        <>
          <Rect x={3.5} y={3.5} width={7} height={7} rx={1.6} stroke={stroke} strokeWidth={1.85} />
          <Rect x={13.5} y={3.5} width={7} height={7} rx={1.6} stroke={stroke} strokeWidth={1.85} />
          <Rect x={3.5} y={13.5} width={7} height={7} rx={1.6} stroke={stroke} strokeWidth={1.85} />
        </>
      ) : null}
      {PATHS[name].map((d, i) => (
        <Path
          key={i}
          d={d}
          stroke={stroke}
          strokeWidth={name === 'check' ? 2 : 1.85}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {name === 'info' ? <Circle cx={12} cy={8} r={0.95} fill={stroke} /> : null}
      {name === 'alert' ? <Circle cx={12} cy={17} r={0.95} fill={stroke} /> : null}
    </Svg>
  );
}
