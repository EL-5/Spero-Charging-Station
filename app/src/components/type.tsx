/**
 * Typography. Archivo for words, Azeret Mono for every figure and label — and
 * the weights come from the generated theme, not from guesses at the call site.
 *
 * React Native has no synthetic weights: `fontWeight: '800'` on a custom family
 * is silently ignored and you get the regular cut. So the theme's
 * (family, weight) pair is resolved here to the concrete loaded font, once.
 */
import { Text, type TextProps, type TextStyle } from 'react-native';

import { useHasAct } from '@/components/act';
import { useTokens } from '@/hooks/use-theme';
import { type as T, faces } from '@/theme';

const ARCHIVO: Record<string, string> = {
  '400': 'Archivo_400Regular',
  '500': 'Archivo_500Medium',
  '600': 'Archivo_600SemiBold',
  '700': 'Archivo_700Bold',
  '800': 'Archivo_800ExtraBold',
};

const AZERET: Record<string, string> = {
  '400': 'AzeretMono_400Regular',
  '500': 'AzeretMono_500Medium',
  '600': 'AzeretMono_600SemiBold',
  '700': 'AzeretMono_700Bold',
};

/** Every font file the app needs, as the fonts hook wants them. */
export const FONT_WEIGHTS = { archivo: ARCHIVO, mono: AZERET } as const;

type ThemeTextStyle = {
  fontFamily: string;
  fontWeight: string;
  fontSize: number;
  lineHeight?: number;
  letterSpacing?: number;
  fontVariant?: readonly string[];
  inkToken?: string;
};

/** Turn a theme type entry into a style React Native will actually honour. */
function resolve(spec: ThemeTextStyle): TextStyle {
  const table = spec.fontFamily === faces.mono ? AZERET : ARCHIVO;
  const family = table[spec.fontWeight] ?? table['400'];
  return {
    fontFamily: family,
    fontSize: spec.fontSize,
    ...(spec.lineHeight === undefined ? null : { lineHeight: spec.lineHeight }),
    ...(spec.letterSpacing === undefined ? null : { letterSpacing: spec.letterSpacing }),
    ...(spec.fontVariant ? { fontVariant: spec.fontVariant as TextStyle['fontVariant'] } : null),
  };
}

type Tone = keyof ReturnType<typeof useTokens> | undefined;

function useResolved(spec: ThemeTextStyle, tone: Tone) {
  const t = useTokens() as Record<string, string>;
  const hasAct = useHasAct();

  let token = (tone as string | undefined) ?? spec.inkToken ?? 'ink';
  // The colour law. A screen that carries the act shows money in ink, so the
  // one orange thing on it is the thing the driver came to do. Resolved here
  // rather than at the call site: a screen that had to remember would forget.
  if (token === 'money' && hasAct) token = 'ink';

  return [resolve(spec), { color: t[token] }] as const;
}

/* ── words ──────────────────────────────────────────────────────────── */

type WordsProps = TextProps & { variant?: keyof typeof T.words; tone?: Tone };

export function Words({ variant = 'body', tone, style, ...rest }: WordsProps) {
  const resolved = useResolved(T.words[variant] as ThemeTextStyle, tone);
  return <Text {...rest} style={[resolved[0], resolved[1], style]} />;
}

/* ── labels ─────────────────────────────────────────────────────────── */

type LabelProps = TextProps & { variant?: keyof typeof T.labels; tone?: Tone };

/** Labels are set in caps because the tracking is built for caps. */
export function Label({ variant = 'lab', tone, style, children, ...rest }: LabelProps) {
  const resolved = useResolved(T.labels[variant] as ThemeTextStyle, tone);
  return (
    <Text {...rest} style={[resolved[0], resolved[1], style]}>
      {typeof children === 'string' ? children.toUpperCase() : children}
    </Text>
  );
}

/* ── figures ────────────────────────────────────────────────────────── */

type FigureSize = 'mega' | 'lead' | 'board' | 'row';

type FigureProps = {
  size?: FigureSize;
  /** Already formatted. Nothing here rounds money. */
  value: string;
  /** The mono unit label that makes a figure readable as a quantity. */
  unit?: string;
  tone?: Tone;
  style?: TextProps['style'];
};

/**
 * A quantity. Tabular by construction, so a kWh value that ticks upward does
 * not reflow — in the prototype that was a convention, here it comes off the
 * style and cannot be forgotten.
 */
export function Figure({ size = 'board', value, unit, tone, style }: FigureProps) {
  const figure = useResolved(T.figures[size] as ThemeTextStyle, tone);
  const unitSpec = T.figures[`${size}_unit` as keyof typeof T.figures] as ThemeTextStyle;
  const unitStyle = useResolved(unitSpec, tone);

  return (
    <Text style={[figure[0], figure[1], style]}>
      {value}
      {unit ? <Text style={[unitStyle[0], unitStyle[1]]}>{` ${unit}`}</Text> : null}
    </Text>
  );
}
