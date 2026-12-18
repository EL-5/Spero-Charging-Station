import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Group, GroupHead, Lede, Tip } from '@/components/bits';
import { Board, Cell, Fact } from '@/components/board';
import { Button } from '@/components/button';
import { Dock, NavBar } from '@/components/chrome';
import { Scale } from '@/components/scale';
import { Screen } from '@/components/screen';
import { Label, Words } from '@/components/type';
import { useReceipt } from '@/hooks/use-receipt';
import { useTariff } from '@/hooks/use-tariff';
import { ghs } from '@/lib/money';
import { space } from '@/theme';

const WORD: Record<string, string> = {
  energy: 'Energy',
  session_fee: 'Session fee',
  idle: 'Idle time',
};

function clock(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('en-GH', { hour: '2-digit', minute: '2-digit', hour12: false });
}

/**
 * 10 · CHARGING COMPLETE.
 *
 * Nothing is live any more, so the gauge is drawn in ink and there is no green
 * anywhere on this screen. Six glyphs do not fit the mega figure, so the cedis
 * lead and the pesewas ride as the unit — exactly as the wallet sets its
 * balance.
 *
 * Every figure comes from `session_charges`, written once by the close trigger.
 * The app adds nothing up: total = energy + fee + idle is a CHECK constraint.
 */
export function Complete() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { session, charges, lines, siteName, loading, error } = useReceipt(id);
  const { tariff } = useTariff();

  const [cedi, pes] = charges ? Number(charges.total).toFixed(2).split('.') : ['—', ''];
  const mins =
    session?.started_at && session.ended_at
      ? Math.max(
          0,
          Math.round(
            (new Date(session.ended_at).getTime() - new Date(session.started_at).getTime()) / 60000,
          ),
        )
      : null;

  return (
    <Screen
      head={
        <NavBar
          title="Charging complete"
          right={<Label variant="lab">{session?.reference ?? ''}</Label>}
        />
      }
      dock={
        <Dock>
          <Button label="Done" tone="ink" onPress={() => router.replace('/home')} />
          <View style={styles.centre}>
            <Button label="All my charges" tone="quiet" onPress={() => router.replace('/history')} />
          </View>
        </Dock>
      }
    >
      <Lede label="Paid · GHS" value={cedi} unit={pes ? `.${pes}` : undefined} tone="money" />

      {siteName ? (
        <Words variant="body">
          {`At ${siteName}. The cable is unlocked — take it out and the bay is free for the next car.`}
        </Words>
      ) : null}

      {loading ? <Words variant="note" style={styles.gap}>Reading…</Words> : null}
      {error ? (
        <View style={styles.gap}>
          <Tip kind="bad" icon="alert">
            {error}
          </Tip>
        </View>
      ) : null}
      {session && !charges ? (
        <View style={styles.gap}>
          <Tip kind="warn" icon="clock">
            Not costed yet. SPERO works the charge out when the charger reports its final reading,
            which usually takes a few seconds.
          </Tip>
        </View>
      ) : null}

      {charges ? (
        <>
          <GroupHead
            title="State of charge"
            right={<Label variant="lab">{`${clock(session?.started_at ?? null)} – ${clock(session?.ended_at ?? null)}`}</Label>}
          />
          <Scale
            value={Math.min(100, (Number(charges.energy_kwh) / 60.5) * 100)}
            setpoint={null}
            state="idle"
            head={`${Number(charges.energy_kwh).toFixed(1)} kWh`}
            label="Energy delivered"
          />

          <Board top>
            <Cell label="Energy" value={Number(charges.energy_kwh).toFixed(1)} unit="kWh" />
            <Cell label="Plugged in" value={mins != null ? `${mins}` : '—'} unit="min" />
            <Cell label="Idle charged" value={`${charges.idle_min}`} unit="min" />
          </Board>

          <GroupHead title="What you paid" right={<Label variant="lab">{charges.currency}</Label>} />
          <Group>
            {lines.map((l) => (
              <Fact
                key={`${l.line_no}`}
                label={`${WORD[l.kind ?? ''] ?? l.kind}${
                  l.quantity != null ? `  ${l.quantity} ${l.unit ?? ''}`.trimEnd() : ''
                }`}
                value={ghs(l.amount)}
              />
            ))}
            <Fact label="Total" value={ghs(charges.total)} unit={charges.currency} total tone="money" />
          </Group>

          {tariff ? (
            <View style={styles.gap}>
              <Words variant="note">
                {`Charged at the ${tariff.name} tariff in force when this session started: GHS ${ghs(tariff.energy_per_kwh)} a kWh plus GHS ${ghs(tariff.session_fee)}.`}
              </Words>
            </View>
          ) : null}
        </>
      ) : null}

      {session?.stop_reason ? (
        <Words variant="note" style={styles.gap}>
          {`Ended: ${session.stop_reason}`}
        </Words>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { marginTop: space['5'] },
  centre: { flexDirection: 'row', justifyContent: 'center' },
});
