import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActScope } from '@/components/act';
import { useTokens } from '@/hooks/use-theme';
import { space } from '@/theme';

/**
 * Every screen starts here: the paper ground, the gutter, the chrome, and the
 * act scope that enforces the one-orange-field rule.
 *
 * The order is fixed — masthead or nav header, then the scrolling body, then
 * the dock, then the tab bar — so a driver's thumb finds the same things in the
 * same places on every screen in the product.
 */
export function Screen({
  children,
  /** This screen paints exactly one orange field. */
  act = false,
  head,
  dock,
  tabs,
  scroll = true,
  /** Edge-to-edge content (a map, say) manages its own gutter. */
  bleed = false,
  style,
  refreshControl,
}: {
  children: ReactNode;
  act?: boolean;
  head?: ReactNode;
  dock?: ReactNode;
  tabs?: ReactNode;
  scroll?: boolean;
  bleed?: boolean;
  style?: ViewStyle;
  refreshControl?: React.ComponentProps<typeof ScrollView>['refreshControl'];
}) {
  const t = useTokens();
  const insets = useSafeAreaInsets();

  const pad: ViewStyle = {
    paddingTop: head ? 0 : insets.top + space['4'],
    paddingBottom: dock || tabs ? space['6'] : insets.bottom + space['6'],
    paddingHorizontal: bleed ? 0 : space.gutter,
    // A short screen fills the viewport rather than stopping halfway down and
    // leaving a third of the phone empty under it. Anything a screen wants
    // pushed to the bottom can then say marginTop:'auto' and mean it; long
    // screens are unaffected, because flexGrow only ever grows.
    flexGrow: 1,
  };

  const body = scroll ? (
    <ScrollView
      style={styles.fill}
      contentContainerStyle={[pad, style]}
      keyboardShouldPersistTaps="handled"
      refreshControl={refreshControl}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.fill, pad, style]}>{children}</View>
  );

  return (
    <ActScope act={act}>
      <View style={[styles.fill, { backgroundColor: t.paper }]}>
        {head ? <View style={{ paddingTop: insets.top }}>{head}</View> : null}
        {body}
        {dock}
        {tabs}
      </View>
    </ActScope>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
