import Svg, { Circle, G, Path } from 'react-native-svg';

import { useTokens } from '@/hooks/use-theme';

/**
 * The car, drawn rather than photographed: a side profile at one stroke
 * weight, in ink on the paper, with the wheels as the only circles. It stands
 * in for every car in the catalogue, because a product that drew the actual
 * model would need a licensed image library and would be wrong for the one
 * car it did not have.
 */
export function Car({ width = 274 }: { width?: number }) {
  const t = useTokens();
  const h = width * (140 / 274);

  return (
    <Svg width={width} height={h} viewBox="0 0 274 140" accessibilityLabel="Your car">
      <G fill="none" stroke={t.ink} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round">
        {/* body */}
        <Path d="M18 100V78c0-6 4-11 10-12l30-6 26-24c3-3 7-5 11-5h66c5 0 9 2 12 6l20 23 42 8c7 1 12 7 12 14v18" />
        <Path d="M18 100h238" />
        {/* glasshouse */}
        <Path d="M86 60h52V32M138 60h44l-18-22h-26" />
      </G>
      {/* sills and shut lines, at rule strength */}
      <G fill="none" stroke={t['rule-2']} strokeWidth={1.2}>
        <Path d="M30 84h30M92 84h101M225 84h25" />
        <Path d="M138 32v28" />
      </G>
      <G fill="none" stroke={t.ink} strokeWidth={1.8}>
        <Circle cx={76} cy={100} r={22} />
        <Circle cx={209} cy={100} r={22} />
      </G>
      <G fill="none" stroke={t['rule-2']} strokeWidth={1.2}>
        <Circle cx={76} cy={100} r={9} />
        <Circle cx={209} cy={100} r={9} />
      </G>
    </Svg>
  );
}
