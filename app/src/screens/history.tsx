import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { Chip, ChipRow, Flag, Group, GroupHead, Lede, ListRow, Tip } from '@/components/bits';
import { StatLine } from '@/components/board';
import { Button } from '@/components/button';
import { IconButton, NavBar, TabBar } from '@/components/chrome';
import { Screen } from '@/components/screen';
import { Figure, Label, Words } from '@/components/type';
import { useCharge } from '@/hooks/use-charge';
import { useHistory } from '@/hooks/use-history';
import { useGarage } from '@/hooks/use-vehicles';
import { ghs, kwh as fmtKwh } from '@/lib/money';
import { space } from '@/theme';

type Period = 'month' | 'three' | 'all';

function monthName(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GH', { month: 'long' });
}

function day(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GH', { day: 'numeric', month: 'short' });
}

/**
 * 12 · HISTORY.
 *
 * The month's spend is the headline, and the three figures that explain it run
 * under it as one dense line rather than as a second board — a summary block
 * above six rows is six objects too many.
 *
 * Every row carries the total the database wrote for that session, so the
 * column cannot disagree with the receipt it opens. The running charge is the
 * top row, carries the set's one live flag, and opens the SESSION rather than a
 * receipt, because a running session has no receipt yet.
 */
export function History() {
  const { sessions, months, totals, sites, loading, error, reload } = useHistory();
  const { charge, open } = useCharge();
  const { vehicles } = useGarage();
  const [period, setPeriod] = useState<Period>('month');

  const car = vehicles.find((v) => v.is_default) ?? vehicles[0];
  const month = months[0];

  const since = useMemo(() => {
    const d = new Date();
    if (period === 'month') return new Date(d.getFullYear(), d.getMonth(), 1);
    if (period === 'three') return new Date(d.getFullYear(), d.getMonth() - 2, 1);
    return new Date(0);
  }, [period]);

  const rows = sessions.filter((s) => new Date(s.started_at) >= since);
  const live = open && charge ? rows.find((s) => s.id === charge.id) : undefined;
  const past = rows.filter((s) => s.id !== live?.id);

  const km =
    car && month?.kwh != null ? Math.round(Number(month.kwh) * car.km_per_kwh) : null;

  return (
    <Screen
      head={
        <NavBar
          title="History"
          onBack={() => router.back()}
          right={<IconButton name="dl" label={`Export ${monthName(month?.month ?? null)} as a PDF`} />}
        />
      }
      tabs={<TabBar live={open} />}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} />}
    >
      <ChipRow>
        <Chip label="This month" on={period === 'month'} onPress={() => setPeriod('month')} />
        <Chip label="Last 3 months" on={period === 'three'} onPress={() => setPeriod('three')} />
        <Chip label="All" on={period === 'all'} onPress={() => setPeriod('all')} />
      </ChipRow>

      {rows.length === 0 && !loading ? (
        <View style={styles.empty}>
          <Words variant="h2">No charges yet</Words>
          <Words variant="body">
            Your first charge will appear here with its receipt, to the pesewa.
          </Words>
          <View style={styles.emptyAction}>
            <Button label="Find a charger" tone="line" onPress={() => router.push('/map')} />
          </View>
        </View>
      ) : (
        <>
          <Lede
            label={`Spent in ${monthName(month?.month ?? null)} · GHS`}
            value={ghs(month?.amount).split('.')[0]}
            unit={`.${ghs(month?.amount).split('.')[1] ?? '00'}`}
            tone="money"
          />
          <StatLine
            items={[
              { value: `${month?.sessions ?? 0}`, unit: 'charges' },
              { value: fmtKwh(month?.kwh, 1), unit: 'kWh' },
              ...(km != null ? [{ value: `${km}`, unit: 'km added' }] : []),
            ]}
          />

          {error ? (
            <View style={styles.gap}>
              <Tip kind="bad" icon="alert">
                {error}
              </Tip>
            </View>
          ) : null}

          <GroupHead title="Newest first" right={<Label variant="lab">GHS</Label>} />
          <Group>
            {live ? (
              <ListRow
                key={live.id}
                icon="bolt"
                title={sites[live.site_id] ?? live.reference}
                sub={`${fmtKwh((live.energy_wh ?? 0) / 1000, 1)} kWh · running now`}
                onPress={() => router.push('/charging')}
                right={<Flag kind="ok">Charging</Flag>}
              />
            ) : null}
            {past.map((s) => (
              <ListRow
                key={s.id}
                icon="bolt"
                title={sites[s.site_id] ?? s.reference}
                sub={`${day(s.started_at)} · ${fmtKwh((s.energy_wh ?? 0) / 1000, 1)} kWh`}
                onPress={() => router.push({ pathname: '/receipt/[id]', params: { id: s.id } })}
                right={
                  totals[s.id] != null ? (
                    <>
                      <Figure size="row" value={ghs(totals[s.id])} tone="money" />
                      <Label variant="lab_sm">{day(s.started_at)}</Label>
                    </>
                  ) : (
                    <Label variant="lab_sm">Not costed</Label>
                  )
                }
              />
            ))}
          </Group>

          <Words variant="note" style={styles.foot}>
            {period === 'month'
              ? `That is everything from ${monthName(month?.month ?? null)}.`
              : 'That is everything in this period.'}
          </Words>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { gap: space['3'], marginTop: space['12'], alignItems: 'center' },
  emptyAction: { width: '100%', maxWidth: 240, marginTop: space['4'] },
  gap: { marginTop: space['5'] },
  foot: { marginTop: space['6'], textAlign: 'center' },
});
