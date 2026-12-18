import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Group, GroupHead, Lede, Tip } from '@/components/bits';
import { Board, Cell, Fact } from '@/components/board';
import { Button } from '@/components/button';
import { Dock, NavBar } from '@/components/chrome';
import { Scale } from '@/components/scale';
import { Screen } from '@/components/screen';
import { Label, Words } from '@/components/type';
import { useChargeLimit } from '@/hooks/use-charge-limit';
import { useReceipt } from '@/hooks/use-receipt';
import { useTariff } from '@/hooks/use-tariff';
import { useGarage } from '@/hooks/use-vehicles';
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
  const { vehicles } = useGarage();
  const { limit } = useChargeLimit();

  /* the car this session was charged into, not whichever car is default now */
  const car =
    vehicles.find((v) => v.id === session?.vehicle_id) ??
    vehicles.find((v) => v.is_default) ??
    null;

  /* THE GAUGE READS STATE OF CHARGE WHEN THE CHARGER REPORTED IT, AND SAYS SO
     WHEN IT DID NOT. OCPP 1.6 carries state of charge in meter values; until
     the gateway mirrors those, soc_start and soc_end are null and this screen
     draws what it actually has — energy against the car's usable figure — under
     a heading that says energy rather than state of charge. */
  const socEnd = session?.soc_end ?? null;
  const socStart = session?.soc_start ?? null;
  const km =
    car && charges ? Math.round(Number(charges.energy_kwh) * car.km_per_kwh) : null;
  const toGo =
    car && socEnd != null && limit != null && socEnd < limit
      ? (((limit - socEnd) / 100) * car.usable_kwh).toFixed(1)
      : null;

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
          {`${km != null ? `${km} km of range added at ${siteName}` : `At ${siteName}`}. The cable is unlocked — take it out and the bay is free for the next car.`}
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
            title={socEnd != null ? 'State of charge' : 'Energy delivered'}
            right={<Label variant="lab">{`${clock(session?.started_at ?? null)} – ${clock(session?.ended_at ?? null)}`}</Label>}
          />
          <Scale
            value={
              socEnd != null
                ? socEnd
                : car
                  ? Math.min(100, (Number(charges.energy_kwh) / car.usable_kwh) * 100)
                  : 0
            }
            setpoint={null}
            state="idle"
            head={socEnd != null ? `${socEnd}%` : `${Number(charges.energy_kwh).toFixed(1)} kWh`}
            label={socEnd != null ? 'State of charge' : 'Energy delivered'}
          />
          {socEnd != null && socStart != null ? (
            <Words variant="note" style={styles.undernote}>
              {`${socStart}% when you plugged in, ${socEnd}% when it stopped.${
                limit != null
                  ? ` You set the limit at ${limit}%${toGo ? `, so there was ${toGo} kWh still to go` : ''}.`
                  : ''
              }`}
            </Words>
          ) : (
            <Words variant="note" style={styles.undernote}>
              The charger did not report your car&apos;s state of charge for this session, so the
              reading above is the energy delivered{car ? ` against the ${car.usable_kwh} kWh this car holds` : ''}.
            </Words>
          )}

          <Board top>
            <Cell label="Energy" value={Number(charges.energy_kwh).toFixed(1)} unit="kWh" />
            <Cell label="Plugged in" value={mins != null ? `${mins}` : '—'} unit="min" />
            {km != null ? (
              <Cell label="Range added" value={`${km}`} unit="km" />
            ) : (
              <Cell label="Idle charged" value={`${charges.idle_min}`} unit="min" />
            )}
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
  undernote: { marginTop: space['2'] },
  gap: { marginTop: space['5'] },
  centre: { flexDirection: 'row', justifyContent: 'center' },
});
