import { router } from 'expo-router';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActScope } from '@/components/act';
import { Notice } from '@/components/notice';
import { Row } from '@/components/row';
import { Figure, Label, Words } from '@/components/type';
import { useHistory } from '@/hooks/use-history';
import { useTokens } from '@/hooks/use-theme';
import { ghs, kwh as fmtKwh } from '@/lib/money';
import { space } from '@/theme';

function monthName(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GH', { month: 'long', year: 'numeric' });
}

function day(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GH', { day: 'numeric', month: 'short' });
}

/**
 * Every charge, and what the months came to. The monthly figures are
 * `v_driver_month` — the database's own roll-up — not a sum performed here, so
 * the app cannot disagree with the ledger.
 */
export function History() {
  const t = useTokens();
  const insets = useSafeAreaInsets();
  const { sessions, months, totals, sites, loading, error, reload } = useHistory();

  const latest = months[0];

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
          <Label variant="lab">Your charges</Label>
          <Words variant="h1" style={styles.title}>
            {latest ? monthName(latest.month) : 'Nothing yet.'}
          </Words>
        </View>

        {latest ? (
          <View style={[styles.month, { borderColor: t.rule }]}>
            <View>
              <Label variant="lab_sm">Spent</Label>
              <Figure size="lead" value={ghs(latest.amount)} unit="GHS" tone="money" />
            </View>
            <View style={styles.monthRight}>
              <View>
                <Label variant="lab_sm">Energy</Label>
                <Figure size="board" value={fmtKwh(latest.kwh, 1)} unit="kWh" />
              </View>
              <View>
                <Label variant="lab_sm">Charges</Label>
                <Figure size="board" value={`${latest.sessions ?? 0}`} />
              </View>
            </View>
          </View>
        ) : null}

        {error ? (
          <View style={styles.problem}>
            <Notice title="Could not read your history" body={error} />
          </View>
        ) : null}

        <View style={styles.board}>
          <Label variant="lab_i">Every charge</Label>
          {sessions.map((s) => (
            <Row
              key={s.id}
              title={sites[s.site_id] ?? s.reference}
              note={`${day(s.started_at)} · ${fmtKwh((s.energy_wh ?? 0) / 1000, 1)} kWh · ${s.state}`}
              onPress={() => router.push({ pathname: '/receipt/[id]', params: { id: s.id } })}
              right={
                totals[s.id] != null ? (
                  <Figure size="row" value={ghs(totals[s.id])} unit="GHS" tone="money" />
                ) : (
                  <Label variant="lab_sm">Open</Label>
                )
              }
            />
          ))}
          {!loading && sessions.length === 0 ? (
            <Words variant="note">No charges yet.</Words>
          ) : null}
        </View>

        {months.length > 1 ? (
          <View style={styles.board}>
            <Label variant="lab_i">By month</Label>
            {months.map((m) => (
              <Row
                key={m.month ?? ''}
                title={monthName(m.month)}
                note={`${m.sessions ?? 0} charges · ${fmtKwh(m.kwh, 1)} kWh`}
                right={<Figure size="row" value={ghs(m.amount)} unit="GHS" tone="money" />}
              />
            ))}
          </View>
        ) : null}
      </ScrollView>
    </ActScope>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  head: { gap: space['2'], marginTop: space['6'] },
  title: { marginTop: space['1'] },
  month: {
    marginTop: space['8'],
    paddingTop: space['4'],
    borderTopWidth: StyleSheet.hairlineWidth * 2,
    gap: space['5'],
  },
  monthRight: { flexDirection: 'row', gap: space['10'] },
  problem: { marginTop: space['6'] },
  board: { marginTop: space['10'], gap: space['3'] },
});
