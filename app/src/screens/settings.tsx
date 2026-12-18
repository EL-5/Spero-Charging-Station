import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Flag, Group, GroupHead, ListRow, Tip } from '@/components/bits';
import { Button } from '@/components/button';
import { NavBar, TabBar } from '@/components/chrome';
import { Screen } from '@/components/screen';
import { Figure, Label, Words } from '@/components/type';
import { useChargeLimit } from '@/hooks/use-charge-limit';
import { useDriver } from '@/hooks/use-driver';
import { useFavourites, useNotices } from '@/hooks/use-notices';
import { useHistory } from '@/hooks/use-history';
import { useScheme, useTokens } from '@/hooks/use-theme';
import { useGarage } from '@/hooks/use-vehicles';
import { useTariff } from '@/hooks/use-tariff';
import { ghs } from '@/lib/money';
import { supabase } from '@/lib/supabase';
import { formatGh } from '@/utils/msisdn';
import { radius, space } from '@/theme';

/**
 * 16 · PROFILE — a directory, not a form.
 *
 * Four groups, and every row in the first carries its own current value, so a
 * driver can read the state of their account without opening anything. The
 * values come from the same hooks the four screens they link to use, so this
 * screen cannot drift from them.
 *
 * There is no headline figure and no colour beyond the verified stamp: a
 * directory that shouts is a directory you have to read twice.
 */
export function Settings() {
  const t = useTokens();
  const scheme = useScheme();
  const { driver, wallet } = useDriver();
  const { vehicles } = useGarage();
  const { unread } = useNotices();
  const { siteIds } = useFavourites();
  const { months } = useHistory();
  const { limit } = useChargeLimit();
  const { tariff } = useTariff();

  const car = vehicles.find((v) => v.is_default) ?? vehicles[0];
  const month = months[0];
  const initials = (driver?.first_name ?? '?').slice(0, 1).toUpperCase();

  return (
    <Screen
      head={
        <NavBar
          title="Profile"
          onBack={() => router.back()}
          right={<Button label="Edit" tone="quiet" onPress={() => router.push('/profile')} />}
        />
      }
      tabs={<TabBar />}
    >
      <View style={styles.who}>
        <View style={[styles.avatar, { backgroundColor: t.ink }]}>
          <Label variant="lab_lg" style={{ color: t.paper }}>
            {initials}
          </Label>
        </View>
        <View style={styles.whoBody}>
          <Words variant="h2" numberOfLines={1}>
            {driver?.first_name ?? 'Your account'}
          </Words>
          <Label variant="lab">Your account is your number</Label>
        </View>
      </View>

      <View style={styles.number}>
        <Figure size="row" value={driver ? formatGh(driver.msisdn) : '—'} />
        <Flag kind="ok">Verified</Flag>
      </View>

      <GroupHead title="Your SPERO" />
      <Group>
        <ListRow
          icon="card"
          title="Wallet and payment"
          sub={driver ? `${ghs(wallet?.balance)} GHS · MTN MoMo` : null}
          onPress={() => router.push('/wallet')}
        />
        <ListRow
          icon="car"
          title={car ? 'My vehicles' : 'Add your car'}
          sub={car ? `${car.make} ${car.model} · ${car.standard}` : 'For range and time estimates'}
          onPress={() => router.push('/garage')}
        />
        <ListRow
          icon="heart"
          title="Saved stations"
          sub={`${siteIds.length} saved`}
          onPress={() => router.push('/favorites')}
        />
        <ListRow
          icon="list"
          title="Charging history"
          sub={`${month?.sessions ?? 0} charges this month`}
          onPress={() => router.push('/history')}
        />
      </Group>

      <GroupHead title="Settings" />
      <Group>
        <ListRow
          icon="bell"
          title="Notifications"
          sub="Charging, money and network"
          onPress={() => router.push('/notifications')}
          right={unread > 0 ? <Label variant="lab">{`${unread} new`}</Label> : undefined}
        />
        <ListRow
          icon={scheme === 'night' ? 'moon' : 'sun'}
          title="Appearance"
          sub={scheme === 'night' ? 'Night · follows your phone' : 'Paper · follows your phone'}
        />
        <ListRow
          icon="plug"
          title="Charge limit"
          sub={`${limit}%`}
          onPress={() => router.push('/garage')}
        />
        <ListRow icon="shield" title="Privacy and data" sub="What we store, and deleting it" />
      </Group>

      <GroupHead title="Help" />
      <Group>
        <ListRow
          icon="info"
          title="How charging works"
          sub="The first-run explainer, any time"
          onPress={() => router.push('/onboarding')}
        />
        <ListRow icon="alert" title="Report a problem with a charger" sub="Tell Operations" />
        <ListRow icon="user" title="Contact SPERO" sub="WhatsApp or call" />
      </Group>

      <GroupHead title="Legal" />
      <Group>
        <ListRow title="Terms of use" />
        <ListRow title="Privacy notice" />
        <ListRow
          title="Tariffs"
          sub={
            tariff
              ? `${ghs(tariff.energy_per_kwh)} / kWh · ${ghs(tariff.session_fee)} session · ${ghs(tariff.idle_per_min)} / min`
              : null
          }
        />
      </Group>

      <View style={styles.gap}>
        <Tip icon="shield">
          SPERO never asks for your MoMo PIN, and never asks for it by SMS or by phone. Every
          payment is approved on your own phone.
        </Tip>
      </View>

      <View style={styles.signout}>
        <Button
          label="Sign out"
          tone="quiet"
          onPress={() => {
            void supabase.auth.signOut();
            router.replace('/sign-in');
          }}
        />
      </View>
      <Words variant="note" style={styles.version}>
        SPERO Charge · Spero Energy Resources Limited
      </Words>
    </Screen>
  );
}

const styles = StyleSheet.create({
  who: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['4'],
    paddingTop: space['2'],
    paddingBottom: space['4'],
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: radius['r-tap'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  whoBody: { flex: 1, gap: space['2'] },
  number: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: space['5'],
  },
  gap: { marginTop: space['6'] },
  signout: { marginTop: space['6'], alignItems: 'center' },
  version: { marginTop: space['3'], textAlign: 'center' },
});
