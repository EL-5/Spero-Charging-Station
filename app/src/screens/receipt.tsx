import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActScope } from '@/components/act';
import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { Board, Cell, Fact } from '@/components/board';
import { Figure, Label, Words } from '@/components/type';
import { useReceipt } from '@/hooks/use-receipt';
import { useTokens } from '@/hooks/use-theme';
import { ghs } from '@/lib/money';
import { space } from '@/theme';

const WORD: Record<string, string> = {
  energy: 'Energy',
  session_fee: 'Session fee',
  idle: 'Idle time',
};

function when(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleString('en-GH', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

/**
 * The receipt. Every figure on it was written once by the database at close,
 * from the tariff in force when the charge started, and `total = energy + fee +
 * idle` is a CHECK constraint. Nothing here adds anything up.
 *
 * No act: money is the subject, so money keeps its own colour.
 */
export function Receipt({ sessionId }: { sessionId: string }) {
  const t = useTokens();
  const insets = useSafeAreaInsets();
  const { session, charges, lines, siteName, loading, error } = useReceipt(sessionId);

  const pending = session && !charges;

  return (
    <ActScope>
      <ScrollView
        style={[styles.fill, { backgroundColor: t.paper }]}
        contentContainerStyle={{
          paddingTop: insets.top + space['4'],
          paddingBottom: insets.bottom + space['6'],
          paddingHorizontal: space.gutter,
        }}
      >
        <View style={styles.head}>
          <Label variant="lab">{session?.reference ?? 'Receipt'}</Label>
          <Words variant="h1" style={styles.title}>
            {siteName ?? 'Charge'}
          </Words>
          <Words variant="note">
            {when(session?.started_at ?? null)} → {when(session?.ended_at ?? null)}
          </Words>
        </View>

        {loading ? <Words variant="note" style={styles.problem}>Reading…</Words> : null}

        {error ? (
          <View style={styles.problem}>
            <Notice title="Could not read this receipt" body={error} />
          </View>
        ) : null}

        {pending ? (
          <View style={styles.problem}>
            <Notice
              kind="caution"
              title="Not costed yet"
              body="SPERO works the charge out when the charger reports its final reading. This usually takes a few seconds."
            />
          </View>
        ) : null}

        {charges ? (
          <>
            <View style={styles.total}>
              <Label variant="lab_sm">Total</Label>
              <Figure size="lead" value={ghs(charges.total)} unit={charges.currency} tone="money" />
            </View>

            <View style={styles.lines}>
              {lines.map((l) => (
                <Fact
                  key={`${l.line_no}`}
                  label={`${WORD[l.kind ?? ''] ?? l.kind}${
                    l.quantity != null ? `  ${l.quantity} ${l.unit ?? ''}`.trimEnd() : ''
                  }`}
                  value={ghs(l.amount)}
                />
              ))}
              {/* The total is the database's own figure, not a sum of the lines
                  above: total = energy + fee + idle is a CHECK constraint, and
                  adding them up here would be the app claiming to know. */}
              <Fact label="Total" value={ghs(charges.total)} unit={charges.currency} total tone="money" />
            </View>

            <View style={styles.energy}>
              <Board>
                <Cell label="Energy" value={Number(charges.energy_kwh).toFixed(1)} unit="kWh" />
                <Cell label="Idle charged" value={`${charges.idle_min}`} unit="min" />
              </Board>
            </View>
          </>
        ) : null}

        {session?.stop_reason ? (
          <Words variant="note" style={styles.problem}>
            Ended: {session.stop_reason}
          </Words>
        ) : null}

        <Button label="Done" tone="ink" onPress={() => router.replace('/home')} style={styles.action} />
        <Button
          label="All my charges"
          tone="quiet"
          onPress={() => router.replace('/history')}
          style={styles.second}
        />
      </ScrollView>
    </ActScope>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  head: { gap: space['2'], marginTop: space['6'] },
  title: { marginTop: space['1'] },
  total: {
    marginTop: space['10'],
    paddingTop: space['4'],
    borderTopWidth: 0,
    gap: space['2'],
  },
  lines: { marginTop: space['8'] },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space['4'],
    paddingVertical: space['3'],
    borderBottomWidth: StyleSheet.hairlineWidth * 2,
  },
  lineLeft: { flex: 1, gap: space['1'] },
  energy: { marginTop: space['8'] },
  problem: { marginTop: space['6'] },
  action: { marginTop: space['10'] },
  second: { marginTop: space['3'] },
});
