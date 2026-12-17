import { router } from 'expo-router';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActScope } from '@/components/act';
import { BayFlag } from '@/components/bay-flag';
import { Notice } from '@/components/notice';
import { Row } from '@/components/row';
import { Figure, Label, Words } from '@/components/type';
import { useBays } from '@/hooks/use-bays';
import { useTokens } from '@/hooks/use-theme';
import { space } from '@/theme';

/**
 * One site, bay by bay. No act on this screen: it is for reading, so the
 * availability figures keep their own colour and nothing shouts.
 *
 * The states are the estate's own — v_bays_public.public_state — which is the
 * same view start-charge checks, so what a driver sees here and what the
 * function will allow cannot disagree.
 */
export function Site({ code }: { code: string }) {
  const t = useTokens();
  const insets = useSafeAreaInsets();
  const { bays, loading, error, reload } = useBays(code);

  const name = bays[0]?.site_name ?? code;
  const free = bays.filter((b) => b.public_state === 'free').length;
  const ceiling = bays.reduce((m, b) => Math.max(m, b.rated_kw ?? 0), 0);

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
          <Label variant="lab">{code}</Label>
          <Words variant="h1" style={styles.title}>
            {name}
          </Words>
          <View style={styles.stats}>
            <View>
              <Label variant="lab_sm">Free now</Label>
              <Figure
                size="board"
                value={`${free}`}
                unit={`/ ${bays.length}`}
                tone={free > 0 ? 'ready' : 'off'}
              />
            </View>
            <View>
              <Label variant="lab_sm">Fastest bay</Label>
              <Figure size="board" value={ceiling ? ceiling.toFixed(0) : '—'} unit="kW" />
            </View>
          </View>
        </View>

        {error ? (
          <View style={styles.problem}>
            <Notice title="Could not read this site" body={error} />
          </View>
        ) : null}

        <View style={styles.board}>
          <Label variant="lab_i">Bays</Label>
          {bays.map((b) => (
            <Row
              key={b.bay_id}
              title={`Bay ${b.bay_no ?? '—'}`}
              note={`${b.standard ?? '—'} · up to ${b.rated_kw ?? '—'} kW`}
              accessibilityLabel={`Bay ${b.bay_no}, ${b.public_state}`}
              disabled={b.public_state !== 'free'}
              onPress={
                b.public_state === 'free'
                  ? () => router.push({ pathname: '/bay/[id]', params: { id: b.bay_id } })
                  : undefined
              }
              right={<BayFlag state={b.public_state} />}
            />
          ))}
          {!loading && bays.length === 0 ? (
            <Words variant="note">No bays are published at this site.</Words>
          ) : null}
        </View>
      </ScrollView>
    </ActScope>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  head: { gap: space['2'], marginTop: space['6'] },
  title: { marginTop: space['1'] },
  stats: { flexDirection: 'row', gap: space['10'], marginTop: space['5'] },
  problem: { marginTop: space['6'] },
  board: { marginTop: space['8'], gap: space['3'] },
});
