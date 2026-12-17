/**
 * Every screen starts here: the paper ground, the gutter, and the act scope
 * that enforces the one-orange-field rule.
 */
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActScope } from '@/components/act';
import { useTokens } from '@/hooks/use-theme';
import { space } from '@/theme';

type ScreenProps = {
  children: ReactNode;
  /** This screen paints exactly one orange field. */
  act?: boolean;
  scroll?: boolean;
  /** Edge-to-edge content (a map, say) manages its own gutter. */
  bleed?: boolean;
  style?: ViewStyle;
};

export function Screen({ children, act = false, scroll = true, bleed = false, style }: ScreenProps) {
  const t = useTokens();
  const insets = useSafeAreaInsets();

  const padding: ViewStyle = {
    paddingTop: insets.top + (bleed ? 0 : space['4']),
    paddingBottom: insets.bottom + space['6'],
    paddingHorizontal: bleed ? 0 : space.gutter,
  };

  const body = scroll ? (
    <ScrollView
      style={styles.fill}
      contentContainerStyle={[padding, style]}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.fill, padding, style]}>{children}</View>
  );

  return (
    <ActScope act={act}>
      <View style={[styles.fill, { backgroundColor: t.paper }]}>{body}</View>
    </ActScope>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
