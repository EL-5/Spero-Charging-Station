import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Label, Words } from '@/components/type';
import { useTokens } from '@/hooks/use-theme';
import { TAP, space } from '@/theme';

/**
 * A ruled row. The rule is the structure in this system — there are no cards
 * and no shadows, because depth here is size, space and the ruling.
 */
export function Row({
  title,
  note,
  right,
  onPress,
  disabled = false,
  accessibilityLabel,
}: {
  title: string;
  note?: string | null;
  right?: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const t = useTokens();

  const body = (
    <>
      <View style={styles.left}>
        <Words variant="name" tone={disabled ? 'ink-dis' : 'ink'} numberOfLines={1}>
          {title}
        </Words>
        {note ? <Label variant="lab_sm">{note}</Label> : null}
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </>
  );

  if (!onPress) {
    return <View style={[styles.row, { borderBottomColor: t.rule }]}>{body}</View>;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { borderBottomColor: t.rule, opacity: disabled ? 0.45 : pressed ? 0.6 : 1 },
      ]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: TAP + space['4'],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space['4'],
    paddingVertical: space['3'],
    borderBottomWidth: StyleSheet.hairlineWidth * 2,
  },
  left: { flex: 1, gap: space['1'] },
  right: { alignItems: 'flex-end', gap: space['1'] },
});
