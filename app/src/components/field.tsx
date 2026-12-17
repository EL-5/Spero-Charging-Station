/**
 * A field: a painted button. The brand colours live here and only here, and
 * `on-field` ink is theme-locked in both schemes — a painted sign does not
 * change colour when the sun goes down.
 *
 * `tone="sun"` is the act. Painting one tells the guard, which demotes every
 * money and data figure on the same screen to ink; painting a second one, or
 * painting one on a screen that did not declare `act`, throws in development.
 */
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { useClaimAct } from '@/components/act';
import { Words } from '@/components/type';
import { useTokens } from '@/hooks/use-theme';
import { TAP, fields, radius, space } from '@/theme';

type Tone = 'sun' | 'grass' | 'plate' | 'quiet';

type FieldProps = {
  label: string;
  onPress?: () => void;
  tone?: Tone;
  disabled?: boolean;
  style?: ViewStyle;
};

const PAINT: Record<Exclude<Tone, 'plate' | 'quiet'>, { rest: string; press: string }> = {
  sun: { rest: fields['field-sun'], press: fields['field-sun-press'] },
  grass: { rest: fields['field-grass'], press: fields['field-grass-press'] },
};

export function Field({ label, onPress, tone = 'sun', disabled = false, style }: FieldProps) {
  const t = useTokens();
  const painted = tone === 'sun' || tone === 'grass';

  // Hooks cannot be conditional, and a quiet button must not claim the act.
  return painted ? (
    <PaintedField label={label} onPress={onPress} tone={tone} disabled={disabled} style={style} />
  ) : (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor: tone === 'plate' ? t['paper-hi'] : 'transparent',
          borderColor: t.rule,
          borderWidth: StyleSheet.hairlineWidth * 2,
          opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
        },
        style,
      ]}
    >
      <Words variant="h3" tone={disabled ? 'ink-dis' : 'ink'}>
        {label}
      </Words>
    </Pressable>
  );
}

function PaintedField({ label, onPress, tone, disabled, style }: Required<Pick<FieldProps, 'label' | 'tone'>> & FieldProps) {
  useClaimAct();
  const paint = PAINT[tone as 'sun' | 'grass'];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: pressed ? paint.press : paint.rest, opacity: disabled ? 0.4 : 1 },
        style,
      ]}
    >
      <View pointerEvents="none">
        <Words variant="h3" style={{ color: fields['on-field'] }}>
          {label}
        </Words>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: TAP + space['2'],
    borderRadius: radius['r-tap'],
    paddingHorizontal: space['6'],
    alignItems: 'center',
    justifyContent: 'center',
  },
});
