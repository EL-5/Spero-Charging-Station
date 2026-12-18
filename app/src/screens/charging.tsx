import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Group, GroupHead, Tip } from '@/components/bits';
import { Board, Cell, Fact, MoneyLine } from '@/components/board';
import { Button } from '@/components/button';
import { Dock, NavBar, TabBar } from '@/components/chrome';
import { LiveField } from '@/components/live-field';
import { Screen } from '@/components/screen';
import { Slider } from '@/components/slider';
import { Label, Words } from '@/components/type';
import { useCharge } from '@/hooks/use-charge';
import { useChargeLimit } from '@/hooks/use-charge-limit';
import { useSites } from '@/hooks/use-sites';
import { useGarage } from '@/hooks/use-vehicles';
import { stopCharge } from '@/lib/functions';
import { ghs, kwh as fmtKwh } from '@/lib/money';
import { space } from '@/theme';

function clock(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('en-GH', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

/**
 * 09 · ACTIVE SESSION — the peak.
 *
 * One figure dominates and the graduated scale is the device: the state of
 * charge over its own gauge, inside the green field, with the charge limit
 * drawn on it as a datum. The control that moves that datum sits immediately
 * beneath, so cause and effect are in the same glance.
 *
 * This screen carries the slider, which is the actuator, so it takes the act
 * and every GHS figure on it demotes to ink with the mono unit label carrying
 * the meaning. Orange is never both things on one screen.
 */
export function Charging() {
  const { charge, reading, live, loading, error, open, stale, ageMs, kwh, kw, soc, estimate, tariff, minutesTo, reload } =
    useCharge();
  const { vehicles } = useGarage();
  const { sites } = useSites();
  const { limit, setLimit, commit, problem: limitProblem } = useChargeLimit();

  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [manual, setManual] = useState<string | null>(null);

  // Reopened after it ended: go to the receipt rather than showing a dead
  // screen with a Stop button that cannot do anything.
  if (!loading && charge && !open) {
    return <Redirect href={{ pathname: '/complete', params: { id: charge.id } }} />;
  }
  /* CHARGING IS A TAB, AND A TAB MUST NOT BOUNCE.
     This used to redirect to Home when no charge was running — so tapping
     CHARGING drew the whole screen from nulls for a moment and then threw the
     driver back where they came from. It reads as the app refusing to open,
     and the dashes it flashes on the way out look like a charge that has gone
     wrong. A tab in a tab bar always opens, and says what it has. */
  if (loading && !charge) {
    return (
      <Screen head={<NavBar title="Charging" />} tabs={<TabBar live={false} />}>
        <View style={styles.pad}>
          <Words variant="note">Looking for a charge…</Words>
        </View>
      </Screen>
    );
  }

  if (!charge) {
    return (
      <Screen
        /* The actuator. Starting energy is the one thing this screen can do
           when there is nothing to stop, so it is the one orange field — and
           the screen has to declare it, or the guard throws in development. */
        act
        head={<NavBar title="Charging" />}
        tabs={<TabBar live={false} />}
        dock={
          <Dock>
            <Button label="Scan a bay" tone="act" onPress={() => router.push('/scan')} />
          </Dock>
        }
      >
        <View style={styles.pad}>
          <Group>
            <GroupHead title="Nothing charging" />
            <Words variant="note" style={styles.under}>
              When a charge is running this is where it lives — what the bay is delivering, what
              it has cost so far, and the button that stops it. Scan the code on a bay to start
              one.
            </Words>
          </Group>
          <View style={styles.gap}>
            <Tip icon="info">
              Your past charges are under History, with the receipt for each.
            </Tip>
          </View>
        </View>
      </Screen>
    );
  }

  const car = vehicles.find((v) => v.is_default) ?? vehicles[0];
  const km = car && kwh != null ? Math.round(kwh * car.km_per_kwh) : null;
  const site = sites.find((s) => s.site_id === charge?.site_id);
  const mins = charge
    ? Math.max(0, Math.round((Date.now() - new Date(charge.started_at).getTime()) / 60000))
    : null;
  const past = soc != null && soc >= limit;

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
    <Screen
      act
      bleed
      head={
        <NavBar
          title={site?.name ?? 'Charging'}
          onBack={() => router.push('/home')}
          right={<Label variant="lab">{charge?.reference ?? ''}</Label>}
        />
      }
      tabs={<TabBar live={open} />}
      dock={
        <Dock>
          <Button
            label={busy ? 'Stopping…' : 'Stop charging'}
            tone="line"
            loading={busy}
            onPress={stop}
          />
        </Dock>
      }
    >
      <LiveField
        pct={soc}
        setpoint={limit}
        /* Minutes to the limit, from the car's own state of charge and what it
           is drawing right now. The kilowatts are on the board below; putting
           them here too would spend the one big figure on the screen saying
           something twice. */
        toGo={(() => {
          if (stale || past) return '—';
          const m = minutesTo(limit);
          return m == null ? '—' : String(m);
        })()}
        unit="min"
        eta={
          stale
            ? 'no reading yet'
            : past
              ? `past the ${limit}% limit`
              : `to ${limit}% at ${kw != null ? kw.toFixed(0) : '—'} kW`
        }
        bay={charge?.reference ?? ''}
      />

      <View style={styles.pad}>
        {/* The control that moves the datum, directly under the gauge it moves. */}
        <Slider value={limit} onChange={setLimit} onCommit={commit} />
        <Words variant="note" style={styles.under}>
          {/* What this says has to be what actually happens. The limit is
              enforced in the database: it decides on a reading, claims the
              decision, and the gateway carries the stop to the charger. So the
              honest promise is "at the next reading", not "immediately", and
              once the decision is taken the screen says that instead. */}
          {live?.stop_requested_at
            ? `Your car reached ${limit}%. SPERO has asked the charger to stop.`
            : past
            ? `Your car is already above ${limit}%. SPERO asks the charger to stop at the next reading.`
            : car
              ? `At ${limit}% this car holds ${((car.usable_kwh * limit) / 100).toFixed(1)} kWh, about ${Math.round((car.usable_kwh * limit * car.km_per_kwh) / 100)} km.`
              : 'Add your car in the garage and SPERO can turn this into kilometres.'}
        </Words>
        {limitProblem ? (
          <View style={styles.gap}>
            <Tip kind="bad" icon="alert">
              {limitProblem}
            </Tip>
          </View>
        ) : null}
      </View>

      <Board top>
        <Cell label="Delivered" value={fmtKwh(kwh, 1)} unit="kWh" />
        <Cell label="Plugged in" value={mins != null ? `${mins}` : '—'} unit="min" />
        <Cell label="GHS so far" value={ghs(estimate)} tone="money" />
      </Board>

      <View style={styles.pad}>
        {stale ? (
          <View style={styles.gap}>
            <Tip kind="warn" icon="clock">
              {ageMs == null
                ? 'The charger has not sent a reading yet. The figures above are not live.'
                : `The last reading was ${Math.round(ageMs / 1000)} seconds ago. The charge may still be running — these figures are not live.`}
            </Tip>
          </View>
        ) : null}

        {/* Every figure below is read from v_session_live, which the database
            prices with the same function that writes the receipt. The tariff is
            shown beside the energy line as the WORKING — the rate the driver
            agreed to — and is never a term this screen multiplies. */}
        <GroupHead title="What you will pay" right={<Label variant="lab">GHS</Label>} />
        {live && tariff ? (
          <>
            <MoneyLine
              label="Energy"
              working={`${fmtKwh(kwh, 1)} kWh × ${ghs(tariff.energy_per_kwh)}`}
              value={ghs(live.energy_amount)}
            />
            <MoneyLine label="Session fee" value={ghs(live.session_fee)} />
            <MoneyLine
              label="Idle fee"
              working={
                live.idle_min > 0
                  ? `${live.idle_min} billable ${live.idle_min === 1 ? 'minute' : 'minutes'} \u00d7 ${ghs(tariff.idle_per_min)}`
                  : `Starts ${tariff.idle_grace_min} minutes after your car stops drawing`
              }
              value={ghs(live.idle_amount)}
              kind={live.idle_amount > 0 ? 'warn' : 'nil'}
            />
            <MoneyLine label="Total so far" value={ghs(estimate)} kind="total" />
          </>
        ) : (
          <Words variant="note">
            {loading
              ? 'Reading the charge\u2026'
              : 'The charge could not be priced just now. Nothing is guessed here \u2014 the figure on your receipt is the database\u2019s, and it will be right.'}
          </Words>
        )}

        <GroupHead title="This session" />
        <Group>
          <Fact label="Started" value={clock(charge?.started_at ?? null)} />
          <Fact label="Range added" value={km != null ? `${km}` : '—'} unit="km" />
          <Fact label="State of charge" value={soc != null ? `${soc}` : '—'} unit="%" />
          <Fact label="Reference" value={charge?.reference ?? '—'} />
        </Group>

        {manual ? (
          <View style={styles.gap}>
            <Tip kind="warn" icon="alert">
              {manual}
            </Tip>
          </View>
        ) : null}
        {problem ? (
          <View style={styles.gap}>
            <Tip kind="bad" icon="alert">
              {problem}
            </Tip>
          </View>
        ) : null}
        {error ? (
          <View style={styles.gap}>
            <Tip kind="bad" icon="alert">
              {error}
            </Tip>
          </View>
        ) : null}

        <View style={styles.gap}>
          <Tip icon="info">
            {`Every figure here was read at ${clock(reading?.taken_at ?? charge?.last_meter_at ?? null)}. The bay keeps the meter, not your phone — if your signal drops, charging carries on and the bill is still right.`}
          </Tip>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: space.gutter, paddingTop: space['5'] },
  under: { marginTop: space['2'] },
  gap: { marginTop: space['5'] },
});
