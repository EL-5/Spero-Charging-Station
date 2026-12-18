import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Flag, Group, GroupHead, SplitAct, Tip } from '@/components/bits';
import { Fact, MoneyLine, StatLine } from '@/components/board';
import { Emblem } from '@/components/emblem';
import { NavBar, IconButton } from '@/components/chrome';
import { Screen } from '@/components/screen';
import { Label, Words } from '@/components/type';
import { useDriver } from '@/hooks/use-driver';
import { useReceipt } from '@/hooks/use-receipt';
import { useTariff } from '@/hooks/use-tariff';
import { useTokens } from '@/hooks/use-theme';
import { ghs, kwh as fmtKwh } from '@/lib/money';
import { space } from '@/theme';

const WORD: Record<string, string> = {
  energy: 'Energy',
  session_fee: 'Session fee',
  idle: 'Idle fee',
};

function stamp(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-GH', { day: 'numeric', month: 'short' })} · ${d.toLocaleTimeString(
    'en-GH',
    { hour: '2-digit', minute: '2-digit', hour12: false },
  )}`;
}

/**
 * 12b · RECEIPT — a document, not a dashboard.
 *
 * So it is drawn as one: a centred head with the emblem, the reference and the
 * stamp, then ruled sections and a total closed by the heavy rule.
 *
 * THERE IS NO ENORMOUS FIGURE AND NO GAUGE ON THIS SCREEN, deliberately.
 * Charging complete already had that moment at 118px, and repeating it here
 * would make the receipt a worse copy of the screen before it.
 *
 * Every amount comes from `session_charges`, written once by the close trigger
 * from the tariff in force at the start. The app adds nothing up: total =
 * energy + fee + idle is a CHECK constraint.
 */
export function Receipt({ sessionId }: { sessionId: string }) {
  const t = useTokens();
  const { session, charges, lines, siteName, loading, error } = useReceipt(sessionId);
  const { driver, wallet } = useDriver();
  const { tariff } = useTariff();

  const pending = session && !charges;
  const failed = session?.state === 'aborted';
  const idle = charges ? Number(charges.idle_amount) : 0;

  return (
    <Screen
      head={
        <NavBar
          title="Receipt"
          onBack={() => router.back()}
          right={<IconButton name="share" label="Share this receipt" />}
        />
      }
    >
      {/* The document head. */}
      <View style={[styles.rhd, { borderBottomColor: t['rule-2'] }]}>
        <Emblem size={40} />
        <Label variant="lab_lg">Spero Energy Resources</Label>
        <Label variant="lab">{session?.reference ?? '—'}</Label>
        <Flag kind={failed ? 'off' : pending ? 'warn' : 'ok'}>
          {failed ? 'Not charged' : pending ? 'Settling' : 'Paid'}
        </Flag>
      </View>

      {loading ? (
        <Words variant="note" style={styles.gap}>
          Reading…
        </Words>
      ) : null}
      {error ? (
        <View style={styles.gap}>
          <Tip kind="bad" icon="alert">
            {error}
          </Tip>
        </View>
      ) : null}

      <GroupHead
        title="Session"
        right={<Label variant="lab">{stamp(session?.started_at ?? null)}</Label>}
      />
      <Group>
        <Fact label="Station" value={siteName ?? '—'} />
        <Fact label="Started" value={stamp(session?.started_at ?? null)} />
        <Fact label="Stopped" value={stamp(session?.ended_at ?? null)} />
        <Fact label="Reference" value={session?.reference ?? '—'} />
      </Group>

      <GroupHead title="Energy" />
      {charges ? (
        <View style={[styles.energy, { borderColor: t['rule-2'] }]}>
          <StatLine
            items={[
              { value: Number(charges.energy_kwh).toFixed(1), unit: 'kWh' },
              { value: `${charges.idle_min}`, unit: 'min idle' },
            ]}
          />
        </View>
      ) : (
        <View style={styles.gap}>
          <Tip kind="warn" icon="clock">
            Not costed yet. SPERO works the charge out when the charger reports its final reading.
          </Tip>
        </View>
      )}

      {charges ? (
        <>
          <GroupHead title="Charges" right={<Label variant="lab">{charges.currency}</Label>} />
          {lines.map((l) => (
            <MoneyLine
              key={`${l.line_no}`}
              label={WORD[l.kind ?? ''] ?? l.kind ?? '—'}
              working={
                l.kind === 'energy' && tariff
                  ? `${fmtKwh(l.quantity ?? charges.energy_kwh, 1)} kWh × ${ghs(tariff.energy_per_kwh)}`
                  : l.kind === 'idle'
                    ? idle > 0
                      ? `${charges.idle_min} min × ${ghs(tariff?.idle_per_min)}`
                      : `Unplugged inside the ${tariff?.idle_grace_min ?? 10}-minute grace`
                    : null
              }
              value={ghs(l.amount)}
              kind={l.kind === 'idle' ? (idle > 0 ? 'warn' : 'nil') : 'normal'}
            />
          ))}
          <MoneyLine label="Total" value={ghs(charges.total)} kind="total" />

          {idle > 0 ? (
            <View style={styles.gap}>
              <Tip kind="warn" icon="clock">
                {`Your car stopped drawing power and was unplugged ${charges.idle_min} minutes after the ${tariff?.idle_grace_min ?? 10}-minute grace.`}
              </Tip>
            </View>
          ) : null}

          <GroupHead title="Paid with" />
          <Group>
            <Fact
              label="MTN MoMo"
              value={driver ? `··· ${driver.msisdn.slice(-4)}` : '—'}
            />
            <Fact label="Settled" value={stamp(charges.computed_at)} />
          </Group>

          <View style={styles.gap}>
            <Tip icon="check">
              {`Settled against your SPERO wallet. Your balance is ${ghs(wallet?.balance)} GHS.`}
            </Tip>
          </View>
        </>
      ) : null}

      {session?.stop_reason ? (
        <Words variant="note" style={styles.gap}>
          {`Ended: ${session.stop_reason}`}
        </Words>
      ) : null}

      <View style={styles.gap}>
        <SplitAct
          left="All my charges"
          right="Done"
          onLeft={() => router.replace('/history')}
          onRight={() => router.replace('/home')}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  rhd: {
    alignItems: 'center',
    gap: space['3'],
    paddingTop: space['4'],
    paddingBottom: space['6'],
    borderBottomWidth: StyleSheet.hairlineWidth * 2,
  },
  energy: {
    paddingVertical: space['3'],
    borderTopWidth: StyleSheet.hairlineWidth * 2,
    borderBottomWidth: StyleSheet.hairlineWidth * 2,
  },
  gap: { marginTop: space['5'] },
});
