import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Flag, Group, GroupHead, ListRow, SplitAct, Tip } from '@/components/bits';
import { Fact } from '@/components/board';
import { Button } from '@/components/button';
import { NavBar, TabBar } from '@/components/chrome';
import { Screen } from '@/components/screen';
import { Label, Words } from '@/components/type';
import { useDriver } from '@/hooks/use-driver';
import { useGarage } from '@/hooks/use-vehicles';
import { useNotices } from '@/hooks/use-notices';
import { useTariff } from '@/hooks/use-tariff';
import { supabase } from '@/lib/supabase';
import { ghs } from '@/lib/money';
import { formatGh } from '@/utils/msisdn';
import { space } from '@/theme';

/**
 * 16 · PROFILE & SETTINGS.
 *
 * The number is the account, the wallet and the MoMo identity, so it is stated
 * once at the top and never asked for again. Everything below is a fact or a
 * destination; the only destructive action is last and is the only red word on
 * the screen.
 */
export function Settings() {
  const { driver, wallet } = useDriver();
  const { vehicles } = useGarage();
  const { unread } = useNotices();
  const { tariff } = useTariff();

  const car = vehicles.find((v) => v.is_default) ?? vehicles[0];

  return (
    <Screen
      head={<NavBar title="Profile" onBack={() => router.back()} />}
      tabs={<TabBar />}
    >
      <View style={styles.who}>
        <Words variant="h1">{driver?.first_name ?? 'Your account'}</Words>
        <Label variant="lab">{driver ? formatGh(driver.msisdn) : '—'}</Label>
      </View>

      <GroupHead title="Payment" />
      <Group>
        <ListRow
          icon="card"
          title="MTN MoMo"
          sub={driver ? `··· ${driver.msisdn.slice(-4)} · this number` : null}
          right={<Flag kind="ok">Ready</Flag>}
        />
        <ListRow
          icon="list"
          title="Wallet"
          sub="Balance and every movement"
          onPress={() => router.push('/wallet')}
          right={<Label variant="lab_sm">{ghs(wallet?.balance)}</Label>}
        />
      </Group>
      <Words variant="note" style={styles.under}>
        Nothing to set up: the number you verified is the wallet every charge settles against.
      </Words>

      <GroupHead title="Your things" />
      <Group>
        <ListRow
          icon="car"
          title="Garage"
          sub={car ? `${car.make} ${car.model}${car.plate ? ` · ${car.plate}` : ''}` : 'No car yet'}
          onPress={() => router.push('/garage')}
        />
        <ListRow
          icon="heart"
          title="Saved stations"
          sub="The ones you come back to"
          onPress={() => router.push('/favorites')}
        />
        <ListRow
          icon="bell"
          title="Notifications"
          sub={unread > 0 ? `${unread} unread` : 'Nothing new'}
          onPress={() => router.push('/notifications')}
        />
        <ListRow
          icon="list"
          title="Charging history"
          sub="Receipts and months"
          onPress={() => router.push('/history')}
        />
      </Group>

      <GroupHead title="What charging costs" />
      <Group>
        {tariff ? (
          <>
            <Fact label="Tariff" value={ghs(tariff.energy_per_kwh)} unit="GHS / kWh" tone="money" />
            <Fact label="Session fee" value={ghs(tariff.session_fee)} unit="GHS" tone="money" />
            <Fact
              label={`Idle after ${tariff.idle_grace_min} min`}
              value={ghs(tariff.idle_per_min)}
              unit="GHS / min"
              tone="money"
            />
          </>
        ) : (
          <Fact label="Tariff" value="—" />
        )}
      </Group>
      <Words variant="note" style={styles.under}>
        The tariff in force when a charge starts is the one it is billed at, whatever changes later.
      </Words>

      <View style={styles.gap}>
        <Tip icon="shield">
          SPERO never asks for your MoMo PIN, and never asks for it by SMS or by phone. Every payment
          is approved on your own phone.
        </Tip>
      </View>

      <View style={styles.gap}>
        <SplitAct
          left="Sign out"
          right="Delete account"
          destructive
          onLeft={() => {
            void supabase.auth.signOut();
            router.replace('/sign-in');
          }}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  who: { gap: space['2'], paddingBottom: space['4'] },
  under: { marginTop: space['2'] },
  gap: { marginTop: space['6'] },
});
