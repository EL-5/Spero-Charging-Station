import { router, usePathname } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Emblem } from '@/components/emblem';
import { Icon, type IconName } from '@/components/icon';
import { Label, Words } from '@/components/type';
import { useTokens } from '@/hooks/use-theme';
import { TAP, radius, space } from '@/theme';

/* ── masthead ─────────────────────────────────────────────────────────
   The emblem sits directly on the paper with nothing behind it — no disc,
   no plate, no glow — and is dropped entirely on night stock, where its
   navy dome cannot be read and there is no reversed version to swap in. */

export function AppBar({ right }: { right?: ReactNode }) {
  const t = useTokens();
  return (
    <View style={[styles.appbar, { borderBottomColor: t.rule }]}>
      <Emblem size={24} />
      <Label variant="lab_i">Spero Charge</Label>
      <View style={styles.spacer} />
      {right}
    </View>
  );
}

/* ── nav header ───────────────────────────────────────────────────────
   Back, a title, one optional action. */

export function NavBar({
  title,
  onBack,
  right,
}: {
  title?: string;
  onBack?: () => void;
  right?: ReactNode;
}) {
  const t = useTokens();
  return (
    <View style={styles.navbar}>
      {onBack ? (
        <IconButton name="chevL" label="Back" onPress={onBack} />
      ) : (
        <View style={{ width: space['3'] }} />
      )}
      <Words variant="h3" numberOfLines={1} style={styles.navTitle}>
        {title ?? ''}
      </Words>
      {right}
    </View>
  );
}

/** 44 × 44 of target whatever the glyph measures. */
export function IconButton({
  name,
  label,
  onPress,
  badge,
  tone,
}: {
  name: IconName;
  label: string;
  onPress?: () => void;
  badge?: number;
  tone?: string;
}) {
  const t = useTokens();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge} unread` : label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.ibtn,
        pressed ? { backgroundColor: t['paper-lo'] } : null,
      ]}
    >
      <Icon name={name} size={20} color={tone ?? t.ink} />
      {badge ? (
        <View style={[styles.badge, { backgroundColor: t.stop, borderColor: t.paper }]}>
          <Label variant="lab_sm" style={{ color: t['on-stop'] }}>
            {`${badge}`}
          </Label>
        </View>
      ) : null}
    </Pressable>
  );
}

/* ── dock ─────────────────────────────────────────────────────────────
   Where the actuator lives, ruled off the content above it. */

export function Dock({ children }: { children: ReactNode }) {
  const t = useTokens();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.dock,
        {
          borderTopColor: t.rule,
          backgroundColor: t.paper,
          paddingBottom: insets.bottom + space['5'],
        },
      ]}
    >
      {children}
    </View>
  );
}

/* ── tab bar ──────────────────────────────────────────────────────────
   Typographic and ruled, opaque. A blurred translucent bar reads
   beautifully over a clean demo and fails over a live map in Accra
   sunlight, which is exactly where this one sits.

   The live lamp exists only while a session is actually running, and it
   is the one green mark permitted outside a reading group or a field. */

const TABS: { href: string; label: string; icon: IconName }[] = [
  { href: '/home', label: 'Home', icon: 'home' },
  { href: '/map', label: 'Map', icon: 'map' },
  { href: '/charging', label: 'Charging', icon: 'bolt' },
  { href: '/history', label: 'History', icon: 'list' },
  { href: '/settings', label: 'Profile', icon: 'user' },
];

export function TabBar({ live = false }: { live?: boolean }) {
  const t = useTokens();
  const insets = useSafeAreaInsets();
  const here = usePathname();

  return (
    <View
      style={[
        styles.tabbar,
        { backgroundColor: t.paper, borderTopColor: t.rule, paddingBottom: insets.bottom + space['2'] },
      ]}
    >
      {TABS.map((tab) => {
        const on = here === tab.href;
        return (
          <Pressable
            key={tab.href}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={tab.label}
            onPress={() => router.push(tab.href as never)}
            style={[
              styles.tabitem,
              { borderTopColor: on ? t.ink : 'transparent' },
            ]}
          >
            {tab.href === '/charging' && live ? (
              <View style={[styles.liveLamp, { backgroundColor: t.ready }]} />
            ) : null}
            <Icon name={tab.icon} size={22} color={on ? t.ink : t['ink-3']} />
            <Label variant="lab_sm" style={{ color: on ? t.ink : t['ink-3'] }}>
              {tab.label}
            </Label>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  appbar: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['2'],
    paddingHorizontal: space.gutter,
    borderBottomWidth: StyleSheet.hairlineWidth * 2,
  },
  spacer: { flex: 1 },

  navbar: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['1'],
    paddingHorizontal: space['2'],
  },
  navTitle: { flex: 1, paddingLeft: 2 },

  ibtn: {
    width: TAP,
    height: TAP,
    borderRadius: radius['r-tap'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 0,
    right: 0,
    minWidth: 20,
    height: 20,
    paddingHorizontal: space['1'],
    borderRadius: radius['r-tap'],
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },

  dock: {
    borderTopWidth: StyleSheet.hairlineWidth * 2,
    paddingTop: space['3'],
    paddingHorizontal: space.gutter,
    gap: space['3'],
  },

  tabbar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth * 2,
    paddingTop: space['2'],
  },
  tabitem: {
    flex: 1,
    minHeight: TAP,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space['1'],
    paddingVertical: space['2'],
    borderTopWidth: 2,
    marginTop: -1,
  },
  liveLamp: { position: 'absolute', top: space['1'], right: '32%', width: 8, height: 8 },
});
