import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ActScope } from '@/components/act';
import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { Board, Cell, StatLine } from '@/components/board';
import { Scale } from '@/components/scale';
import { Figure, Label, Words } from '@/components/type';
import { useCharge } from '@/hooks/use-charge';
import { useDriver } from '@/hooks/use-driver';
import { useGarage } from '@/hooks/use-vehicles';
import { useTokens } from '@/hooks/use-theme';
import { stopCharge } from '@/lib/functions';
import { ghs, kwh as fmtKwh } from '@/lib/money';
import { space } from '@/theme';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * The charge, while it is happening.
 *
 * NO ACT ON THIS SCREEN. The energy going into the car is the live thing, so
 * the kWh datum is the one orange figure and Stop is a plate control. Painting
 * Stop orange would demote the datum to ink and make ending the charge look
 * like the point of the screen, which it is not.
 *
 * Everything here survives the app being closed and reopened: the session is
 * found by query, not by having been present when it started.
 */
export function Charging() {
  const t = useTokens();
  const insets = useSafeAreaInsets();
  const { charge, reading, loading, error, open, stale, ageMs, kwh, kw, soc, estimate, tariff, reload } =
    useCharge();
  const { vehicles } = useGarage();
  const { driver } = useDriver();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [manual, setManual] = useState<string | null>(null);

  // Reopened after it ended: go to the receipt rather than showing a dead
  // screen with a Stop button that cannot do anything.
  if (!loading && charge && !open) {
    return <Redirect href={{ pathname: '/receipt/[id]', params: { id: charge.id } }} />;
  }
  if (!loading && !charge) return <Redirect href="/home" />;

  const car = vehicles.find((v) => v.is_default) ?? vehicles[0];
  const km = car && kwh != null ? Math.round(kwh * car.km_per_kwh) : null;

  async function stop() {
    if (!charge) return;
    setBusy(true);
    setProblem(null);
    setManual(null);

    const r = await stopCharge(charge.id);

    setBusy(false);
    if (!r.ok) {
      // The charger never answered. The charge is not lost — it is handed to
      // Operations to close, and the driver is told that plainly rather than
      // being left tapping a button that will not work.
      if ((r as { needs_manual_close?: boolean }).needs_manual_close) {
        setManual(r.reason);
        return;
      }
      setProblem(r.reason);
      return;
    }
    await reload();
  }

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
          <Label variant="lab">{charge?.reference ?? 'Charging'}</Label>
          <Words variant="h2" style={styles.title}>
            {charge?.state === 'suspended'
              ? 'Paused by the car.'
              : charge?.state === 'starting'
                ? 'Starting…'
                : charge?.state === 'finishing'
                  ? 'Finishing…'
                  : 'Charging.'}
          </Words>
        </View>

        {/* The datum. The one orange figure on the screen. */}
        <View style={styles.datum}>
          <Figure size="mega" value={fmtKwh(kwh, 1)} unit="kWh" tone={stale ? 'ink-3' : 'money'} />
        </View>

        {/* The graduated scale: battery against the limit the driver set. The
            datum is the setpoint, not a second fill. */}
        <View style={styles.scale}>
          <Scale
            value={soc ?? 0}
            setpoint={driver?.charge_limit_pct ?? null}
            head={soc != null ? `${soc}%` : '—'}
            state={stale ? 'idle' : charge?.state === 'suspended' ? 'idle' : 'ready'}
            label="State of charge against your limit"
          />
        </View>

        <Board top>
          <Cell
            label="Now"
            value={kw != null ? kw.toFixed(1) : '—'}
            unit="kW"
            tone={stale ? 'ink-3' : undefined}
          />
          <Cell label="Battery" value={soc != null ? `${soc}` : '—'} unit="%" />
          <Cell label="Range added" value={km != null ? `${km}` : '—'} unit="km" />
        </Board>

        {reading ? (
          <View style={styles.telemetry}>
            <StatLine
              items={[
                { value: kw != null ? kw.toFixed(1) : '—', unit: 'kW' },
                { value: fmtKwh(kwh, 2), unit: 'kWh' },
                { value: `${Math.max(0, Math.round((charge?.idle_seconds ?? 0) / 60))}`, unit: 'min idle' },
              ]}
            />
          </View>
        ) : null}

        {stale ? (
          <View style={styles.problem}>
            <Notice
              kind="caution"
              title="No reading for a while"
              body={
                ageMs == null
                  ? 'The charger has not sent a reading yet. The figures above are not live.'
                  : `The last reading was ${Math.round(ageMs / 1000)} seconds ago. The charge may still be running — these figures are not live.`
              }
            />
          </View>
        ) : null}

        <View style={[styles.cost, { borderColor: t.rule }]}>
          <Label variant="lab_sm">Estimated so far</Label>
          <Figure size="lead" value={ghs(estimate)} unit="GHS" />
          <Words variant="note">
            {tariff
              ? `${ghs(tariff.energy_per_kwh)} a kWh plus a ${ghs(tariff.session_fee)} session fee. The final figure is worked out by SPERO when the charge closes.`
              : 'The final figure is worked out by SPERO when the charge closes.'}
          </Words>
        </View>

        {manual ? (
          <View style={styles.problem}>
            <Notice kind="caution" title="The charger did not answer" body={manual} />
          </View>
        ) : null}
        {problem ? (
          <View style={styles.problem}>
            <Notice title="Could not stop the charge" body={problem} />
          </View>
        ) : null}
        {error ? (
          <View style={styles.problem}>
            <Notice title="Could not read the charge" body={error} />
          </View>
        ) : null}

        <Button
          label={busy ? 'Stopping…' : 'Stop charging'}
          tone="line"
          disabled={busy}
          onPress={stop}
          style={styles.action}
        />
        <Button
          label="Leave it running"
          tone="quiet"
          onPress={() => router.replace('/home')}
          style={styles.second}
        />
      </ScrollView>
    </ActScope>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  head: { gap: space['2'], marginTop: space['4'] },
  title: { marginTop: space['1'] },
  datum: { marginTop: space['10'], alignItems: 'flex-start' },
  scale: { marginTop: space['10'] },
  telemetry: { marginTop: space['4'] },
  cost: {
    marginTop: space['10'],
    paddingTop: space['4'],
    borderTopWidth: StyleSheet.hairlineWidth * 2,
    gap: space['2'],
  },
  problem: { marginTop: space['6'] },
  action: { marginTop: space['10'] },
  second: { marginTop: space['3'] },
});
