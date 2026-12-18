import { router } from 'expo-router';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { Flag, Group, GroupHead, Lede, ListRow, Tip } from '@/components/bits';
import { Board, Cell } from '@/components/board';
import { Button, ButtonRow } from '@/components/button';
import { LiveField } from '@/components/live-field';
import { Dock, NavBar, TabBar } from '@/components/chrome';
import { Screen } from '@/components/screen';
import { Figure, Label, Words } from '@/components/type';
import { useCharge } from '@/hooks/use-charge';
import { useDriver } from '@/hooks/use-driver';
import { useHistory } from '@/hooks/use-history';
import { useTariff } from '@/hooks/use-tariff';
import { useWallet } from '@/hooks/use-wallet';
import { ghs } from '@/lib/money';
import { space } from '@/theme';

const KIND: Record<string, string> = {
  topup: 'Top-up',
  charge: 'Charge',
  refund: 'Refund',
  adjustment: 'Adjustment',
  hold: 'Held',
  release: 'Released',
};

function day(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GH', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

/**
 * 11 · WALLET.
 *
 * The balance is the subject, so it is the mega figure and it keeps the money
 * colour — this screen carries no orange field, which is why it may.
 *
 * Six glyphs do not fit at 118px, so the cedis lead and the pesewas ride as the
 * unit.
 */
export function Wallet() {
  const { driver, wallet, error } = useDriver();
  const { movements, loading, reload } = useWallet();
  const { months } = useHistory();
  const { tariff } = useTariff();
  const { charge, open, estimate, soc } = useCharge();

  // A charge in progress is the one thing changing this balance, so it is the
  // screen's single orange field — which means the balance beside it demotes
  // to ink, and the mono unit carries the meaning instead.
  const after =
    wallet != null && estimate != null ? Number(wallet.balance) - estimate : null;
  const kwhLeft =
    wallet != null && tariff ? Math.round(Number(wallet.balance) / tariff.energy_per_kwh) : null;

  const [cedi, pes] = ghs(wallet?.balance).split('.');
  const month = months[0];

  // What it takes to start: the session fee plus five kWh, which is what
  // authorise_charge() requires before it will let a charge begin.
  const floor = tariff ? tariff.session_fee + 5 * tariff.energy_per_kwh : null;
  const low = floor != null && wallet != null && Number(wallet.balance) < floor;

  return (
    <Screen
      act={open}
      head={<NavBar title="Wallet" onBack={() => router.back()} />}
      tabs={<TabBar live={open} />}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} />}
      dock={
        <Dock>
          <ButtonRow>
            <View style={styles.half}>
              <Button label="Top up" tone="ink" icon="plus" disabled />
            </View>
            <View style={styles.half}>
              <Button label="Send" tone="line" icon="up" disabled />
            </View>
          </ButtonRow>
          <Words variant="note" style={styles.centre}>
            Top-ups need a Mobile Money merchant agreement, which Spero does not have yet. Nothing in
            the app can add money until it does.
          </Words>
        </Dock>
      }
    >
      <Lede label="Available · GHS" value={cedi} unit={pes ? `.${pes}` : undefined} tone="money" />
      <Words variant="note">
        {kwhLeft != null && tariff
          ? `About ${kwhLeft} kWh at today's tariff of ${ghs(tariff.energy_per_kwh)} GHS / kWh.`
          : 'Nothing in the wallet yet.'}
      </Words>

      {open && charge ? (
        <View style={styles.live}>
          <LiveField
            pct={soc}
            setpoint={null}
            toGo={ghs(estimate)}
            unit="GHS"
            eta={`pending · ${charge.reference}`}
            bay="Charging now"
          />
          <View style={styles.after}>
            <Label variant="lab">Leaves you</Label>
            <Figure size="row" value={ghs(after)} unit="GHS" />
          </View>
        </View>
      ) : null}

      {low ? (
        <View style={styles.gap}>
          <Tip kind="warn" icon="alert">
            {`A charge will not start below GHS ${ghs(floor)} — the session fee plus five kWh. That is the database's rule, not the app's, so topping up is the only way past it.`}
          </Tip>
        </View>
      ) : null}

      <Board top>
        <Cell label="Spent this month" value={ghs(month?.amount)} tone="money" />
        <Cell label="Charges" value={`${month?.sessions ?? 0}`} />
      </Board>

      {error ? (
        <View style={styles.gap}>
          <Tip kind="bad" icon="alert">
            {error}
          </Tip>
        </View>
      ) : null}

      <GroupHead title="How you pay" right={<Label variant="lab">Default first</Label>} />
      <Group>
        <ListRow
          icon="card"
          title="MTN MoMo"
          sub={driver ? `··· ${driver.msisdn.slice(-4)} · Default` : null}
          right={<Flag kind="ok">Default</Flag>}
        />
      </Group>
      <Words variant="note" style={styles.under}>
        Mobile Money settles in seconds. Nothing else can be added until Spero has a merchant
        agreement.
      </Words>

      <GroupHead
        title="Every movement"
        right={<Label variant="lab">{`${movements.length}`}</Label>}
      />
      <Group>
        {movements.map((m) => (
          <ListRow
            key={`${m.id}`}
            title={KIND[m.kind] ?? m.kind}
            sub={[day(m.occurred_at), m.memo].filter(Boolean).join(' · ')}
            onPress={
              m.session_id
                ? () => router.push({ pathname: '/receipt/[id]', params: { id: m.session_id! } })
                : undefined
            }
            right={
              <>
                <Figure
                  size="row"
                  value={
                    Number(m.amount_in) > 0
                      ? `+${ghs(m.amount_in)}`
                      : `−${ghs(m.amount_out)}`
                  }
                  tone={Number(m.amount_in) > 0 ? 'ready' : 'money'}
                />
                {m.balance_after != null ? (
                  <Label variant="lab_sm">{`${ghs(m.balance_after)} after`}</Label>
                ) : null}
              </>
            }
          />
        ))}
      </Group>

      {!loading && movements.length === 0 ? (
        <Words variant="note" style={styles.gap}>
          Nothing has moved through this wallet yet.
        </Words>
      ) : null}

      <View style={styles.gap}>
        <Tip icon="shield">
          SPERO never asks for your MoMo PIN. Every payment is approved on your own phone.
        </Tip>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { marginTop: space['5'] },
  half: { flex: 1 },
  live: { marginTop: space['6'] },
  after: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingTop: space['3'],
  },
  under: { marginTop: space['2'] },
  centre: { textAlign: 'center' },
});
