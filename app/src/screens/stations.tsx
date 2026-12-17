import { router } from 'expo-router';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActScope } from '@/components/act';
import { Figure, Label, Words } from '@/components/type';
import { useSites } from '@/hooks/use-sites';
import { useTokens } from '@/hooks/use-theme';
import { space } from '@/theme';

import { SiteRow } from './home/site-row';

/**
 * No act here, so the availability figures keep their own colour — this screen
 * is for reading, not for doing.
 */
export function Stations() {
  const t = useTokens();
  const insets = useSafeAreaInsets();
  const { sites, loading, error, reload } = useSites();

  const drawing = sites.reduce((n, s) => n + (s.kw_now ?? 0), 0);

  return (
    <ActScope>
      <ScrollView
        style={[styles.fill, { backgroundColor: t.paper }]}
        contentContainerStyle={{
          paddingTop: insets.top + space['4'],
          paddingBottom: insets.bottom + space['6'],
          paddingHorizontal: space.gutter,
        }}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={reload} tintColor={t['ink-3']} />
        }
      >
        <View style={styles.head}>
          <Label variant="lab">Stations</Label>
          <Words variant="h1" style={styles.title}>
            {sites.length} {sites.length === 1 ? 'site' : 'sites'}.
          </Words>
          <Figure size="board" value={drawing.toFixed(0)} unit="kW now" tone="ink-3" />
        </View>

        {error ? (
          <Words variant="note" tone="stop-fig" style={styles.problem}>
            {error}
          </Words>
        ) : null}

        <View style={styles.board}>
          {sites.map((s) => (
            <SiteRow
              key={s.site_id}
              site={s}
              onPress={() =>
                s.code
                  ? router.push({ pathname: '/site/[code]', params: { code: s.code } })
                  : undefined
              }
            />
          ))}
        </View>
      </ScrollView>
    </ActScope>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  head: { gap: space['2'], marginTop: space['6'] },
  title: { marginTop: space['1'] },
  problem: { marginTop: space['6'] },
  board: { marginTop: space['8'] },
});
