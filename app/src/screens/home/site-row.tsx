import { Pressable, StyleSheet, View } from 'react-native';

import { Figure, Label, Words } from '@/components/type';
import type { SiteRow as Site } from '@/hooks/use-sites';
import { useTokens } from '@/hooks/use-theme';
import { TAP, space } from '@/theme';

/** One site, as a row on the board. Private to the home screen. */
export function SiteRow({ site, onPress }: { site: Site; onPress?: () => void }) {
  const t = useTokens();
  const free = site.free ?? 0;
  const total = site.total ?? 0;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${site.name ?? 'Site'}, ${free} of ${total} bays free`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { borderBottomColor: t.rule, opacity: pressed ? 0.6 : 1 },
      ]}
    >
      <View style={styles.left}>
        <Words variant="name" numberOfLines={1}>
          {site.name ?? '—'}
        </Words>
        <Label variant="lab_sm">
          {[site.code, site.area].filter(Boolean).join(' · ') || '—'}
        </Label>
      </View>

      <View style={styles.right}>
        <Figure
          size="board"
          value={`${free}`}
          unit={`/ ${total}`}
          tone={free > 0 ? 'ready' : 'off'}
        />
        <Label variant="lab_sm">{free > 0 ? 'free' : 'all busy'}</Label>
      </View>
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
