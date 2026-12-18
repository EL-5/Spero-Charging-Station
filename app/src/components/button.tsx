import { ActivityIndicator, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { useClaimAct } from '@/components/act';
import { Icon, type IconName } from '@/components/icon';
import { Label, Words } from '@/components/type';
import { useTokens } from '@/hooks/use-theme';
import { TAP, fields, radius, space } from '@/theme';

/**
 * Five treatments, and the choice between them is the colour law.
 *
 *   ink    the primary action on every screen that is NOT starting energy.
 *          Navy is what the board is printed with, so on paper it is a navy
 *          block with paper lettering and at night the same block reversed.
 *   act    the actuator — the orange field, and the only orange fill on a
 *          screen. It claims the act, which demotes every money figure on that
 *          screen to ink. Use it for starting a charge and nothing else.
 *   ready  the green field. A free bay, a settled payment.
 *   line   the second action beside a primary.
 *   quiet  a bare text action. It has no shape to carry a radius, so the
 *          affordance is tracked mono caps in full ink instead.
 *   stop   semantic, outside the brand, and the one fill lettered white.
 *
 * Full radius throughout, because radius means you can press it. Disabled is
 * drawn at the strength of a rule with a dashed edge rather than at an opacity
 * nobody can audit.
 */

export type ButtonTone = 'ink' | 'act' | 'ready' | 'line' | 'quiet' | 'stop';

type Props = {
  label: string;
  onPress?: () => void;
  tone?: ButtonTone;
  icon?: IconName;
  iconFilled?: boolean;
  disabled?: boolean;
  loading?: boolean;
  /** A second, quieter fact carried across the same button — the tariff inside
   *  the actuator, so the price is read in the same glance as the act. It sits
   *  at the far end of the button rather than under the label, because a
   *  button is one line of furniture, not a stack. */
  sub?: string;
  style?: ViewStyle;
  accessibilityLabel?: string;
};

export function Button(props: Props) {
  // A painted field claims the act; nothing else may. Hooks cannot be
  // conditional, so the painted case is its own component.
  return props.tone === 'act' ? <ActButton {...props} /> : <PlainButton {...props} />;
}

function Body({
  label,
  icon,
  iconFilled,
  colour,
  quiet,
  loading,
  sub,
}: {
  label: string;
  icon?: IconName;
  iconFilled?: boolean;
  colour: string;
  quiet: boolean;
  loading?: boolean;
  sub?: string;
}) {
  if (loading) {
    // A graduation sweeping the foot of the button, not a spinning ring — this
    // product has no circles it did not earn. ActivityIndicator is the nearest
    // native equivalent and is kept small enough not to become one.
    return <ActivityIndicator size="small" color={colour} />;
  }
  const face = (
    <View style={styles.inner} pointerEvents="none">
      {icon ? <Icon name={icon} size={quiet ? 15 : 18} color={colour} filled={iconFilled} /> : null}
      {quiet ? (
        <Label variant="lab" style={{ color: colour }}>
          {label}
        </Label>
      ) : (
        <Words variant="h3" style={{ color: colour }}>
          {label}
        </Words>
      )}
    </View>
  );

  if (!sub) return face;
  return (
    <View style={styles.wide} pointerEvents="none">
      {face}
      <Label variant="btn_sub" style={{ color: colour }}>
        {sub}
      </Label>
    </View>
  );
}

function PlainButton({
  label,
  onPress,
  tone = 'ink',
  icon,
  iconFilled,
  disabled = false,
  loading = false,
  sub,
  style,
  accessibilityLabel,
}: Props) {
  const t = useTokens();
  const quiet = tone === 'quiet';

  const paint = {
    ink: { rest: t.ink, press: t['ink-2'], on: t.paper, border: 'transparent' },
    ready: { rest: fields['field-grass'], press: fields['field-grass-press'], on: fields['on-field'], border: fields['on-field'] },
    line: { rest: 'transparent', press: t['paper-lo'], on: t.ink, border: t.ink },
    quiet: { rest: 'transparent', press: 'transparent', on: t.ink, border: 'transparent' },
    stop: { rest: t.stop, press: t.stop, on: t['on-stop'], border: 'transparent' },
  }[tone as Exclude<ButtonTone, 'act'>];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        quiet ? styles.quiet : styles.base,
        {
          backgroundColor: disabled ? 'transparent' : pressed ? paint.press : paint.rest,
          borderColor: disabled ? t['rule-2'] : paint.border,
          borderStyle: disabled ? ('dashed' as const) : ('solid' as const),
        },
        style,
      ]}
    >
      <Body
        label={label}
        icon={icon}
        iconFilled={iconFilled}
        colour={disabled ? t['ink-dis'] : paint.on}
        quiet={quiet}
        loading={loading}
        sub={sub}
      />
    </Pressable>
  );
}

function ActButton({
  label,
  onPress,
  icon,
  iconFilled,
  disabled = false,
  loading = false,
  sub,
  style,
  accessibilityLabel,
}: Props) {
  useClaimAct();
  const t = useTokens();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor: disabled
            ? 'transparent'
            : pressed
              ? fields['field-sun-press']
              : fields['field-sun'],
          borderColor: disabled ? t['rule-2'] : fields['on-field'],
          borderStyle: disabled ? ('dashed' as const) : ('solid' as const),
        },
        style,
      ]}
    >
      <Body
        label={label}
        icon={icon}
        iconFilled={iconFilled}
        sub={sub}
        colour={disabled ? t['ink-dis'] : fields['on-field']}
        quiet={false}
        loading={loading}
      />
    </Pressable>
  );
}

/** Two buttons side by side, each taking half the dock. */
export function ButtonRow({ children }: { children: React.ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

const styles = StyleSheet.create({
  /* .btn.wide — the label at one end, the fact at the other */
  wide: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    alignSelf: 'stretch',
  },
  base: {
    minHeight: 52,
    borderRadius: radius['r-tap'],
    borderWidth: 1.5,
    paddingHorizontal: space['5'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  quiet: {
    minHeight: TAP,
    alignSelf: 'flex-start',
    paddingHorizontal: space['2'],
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0,
  },
  inner: { flexDirection: 'row', alignItems: 'center', gap: space['2'] },
  row: { flexDirection: 'row', gap: space['3'] },
});
