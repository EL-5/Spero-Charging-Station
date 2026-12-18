import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Group, GroupHead, ListRow } from '@/components/bits';
import { NavBar } from '@/components/chrome';
import { Icon } from '@/components/icon';
import { Screen } from '@/components/screen';
import { Words } from '@/components/type';
import { useTokens } from '@/hooks/use-theme';
import { useAppearance, type Appearance as Mode } from '@/lib/appearance';
import { space } from '@/theme';

const OPTIONS: { mode: Mode; title: string; sub: string }[] = [
  {
    mode: 'system',
    title: 'Follow my phone',
    sub: 'Paper by day, night by night — whatever the phone is set to',
  },
  { mode: 'paper', title: 'Paper', sub: 'Always the light stock' },
  { mode: 'night', title: 'Night', sub: 'Always the dark stock' },
];

/**
 * APPEARANCE — three options, because three options are what this needs.
 *
 * Not a toggle. A toggle has two states and this has three, and the third —
 * following the phone — is the one most people want and the one a two-state
 * switch cannot express.
 *
 * The chosen row carries a check, not a radio: this product has no circles it
 * did not earn, and the check is the same mark the filter chips use.
 */
export function AppearanceScreen() {
  const t = useTokens();
  const { mode, set } = useAppearance();

  return (
    <Screen head={<NavBar title="Appearance" onBack={() => router.back()} />}>
      <GroupHead title="Stock" />
      <Group>
        {OPTIONS.map((o) => (
          <ListRow
            key={o.mode}
            icon={o.mode === 'night' ? 'moon' : o.mode === 'paper' ? 'sun' : 'clock'}
            title={o.title}
            body={o.sub}
            onPress={() => set(o.mode)}
            accessibilityLabel={`${o.title}${mode === o.mode ? ', chosen' : ''}`}
            right={
              mode === o.mode ? (
                <View style={styles.mark}>
                  <Icon name="check" size={18} color={t.ink} />
                </View>
              ) : undefined
            }
          />
        ))}
      </Group>

      <Words variant="note" style={styles.under}>
        Night stock is not a dimmed version of the paper one. It is the same drawing printed the
        other way round, so a figure that stands out by day stands out by night — nothing here gets
        quieter because the room did.
      </Words>
    </Screen>
  );
}

const styles = StyleSheet.create({
  mark: { width: 24, alignItems: 'flex-end' },
  under: { marginTop: space['5'] },
});
