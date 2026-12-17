import { router } from 'expo-router';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { Group, GroupHead, Lede, ListRow, Tip } from '@/components/bits';
import { Board, Cell } from '@/components/board';
import { Button } from '@/components/button';
import { Dock, NavBar } from '@/components/chrome';
import { Screen } from '@/components/screen';
import { Figure, Label, Words } from '@/components/type';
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
  const { wallet, error } = useDriver();
  const { movements, loading, reload } = useWallet();
  const { months } = useHistory();
  const { tariff } = useTariff();

  const [cedi, pes] = ghs(wallet?.balance).split('.');
  const month = months[0];

  // What it takes to start: the session fee plus five kWh, which is what
  // authorise_charge() requires before it will let a charge begin.
  const floor = tariff ? tariff.session_fee + 5 * tariff.energy_per_kwh : null;
  const low = floor != null && wallet != null && Number(wallet.balance) < floor;

  return (
    <Screen
      head={<NavBar title="Wallet" onBack={() => router.back()} />}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} />}
      dock={
        <Dock>
          <Button label="Top up with MoMo" tone="ink" icon="card" disabled />
          <Words variant="note" style={styles.centre}>
            Top-ups need a Mobile Money merchant agreement, which Spero does not have yet. Nothing in
            the app can add money until it does.
          </Words>
        </Dock>
      }
    >
      <Lede label="Balance · GHS" value={cedi} unit={pes ? `.${pes}` : undefined} tone="money" />

      {wallet && Number(wallet.reserved) > 0 ? (
        <Words variant="body">
          {`${ghs(wallet.reserved)} of that is held against a charge in progress.`}
        </Words>
      ) : null}

      {low ? (
        <View style={styles.gap}>
          <Tip kind="warn" icon="alert">
            {`A charge will not start below ${ghs(floor)} — the session fee plus five kWh. That is the database's rule, not the app's, so topping up is the only way past it.`}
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
  centre: { textAlign: 'center' },
});
