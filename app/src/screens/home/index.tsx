import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useFigureInk } from '@/components/act';
import { Field } from '@/components/field';
import { Screen } from '@/components/screen';
import { Figure, Label, Words } from '@/components/type';
import { useDriver } from '@/hooks/use-driver';
import { useSites } from '@/hooks/use-sites';
import { useTokens } from '@/hooks/use-theme';
import { ghs } from '@/lib/money';
import { space } from '@/theme';

import { SiteRow } from './site-row';

export function Home() {
  const t = useTokens();
  const { driver, wallet, error: driverError } = useDriver();
  const { sites, loading, error: sitesError } = useSites();

  // This screen carries the act, so the balance is ink. One call; the screen
  // does not get to decide.
  const balanceInk = useFigureInk();

  const nearest = sites.slice(0, 4);
  const freeNow = sites.reduce((n, s) => n + (s.free ?? 0), 0);

  return (
    <Screen act>
      <View style={styles.head}>
        <Label variant="lab">
          {driver?.first_name ? `Hello, ${driver.first_name}` : 'Spero Charge'}
        </Label>
        <Words variant="h1" style={styles.title}>
          {freeNow > 0 ? `${freeNow} bays free now.` : 'Every bay is busy.'}
        </Words>
      </View>

      <View style={[styles.wallet, { borderColor: t.rule }]}>
        <Label variant="lab_sm">Wallet</Label>
        <Figure size="lead" value={ghs(wallet?.balance)} unit="GHS" style={{ color: balanceInk }} />
        {wallet && wallet.reserved > 0 ? (
          <Words variant="note">{ghs(wallet.reserved)} GHS is held for a charge in progress.</Words>
        ) : null}
      </View>

      <Field
        label="Scan a charger"
        tone="sun"
        onPress={() => router.push('/stations')}
        style={styles.action}
      />

      <View style={styles.board}>
        <Label variant="lab_i">Nearest sites</Label>
        {loading ? <Words variant="note">Reading the estate…</Words> : null}
        {sitesError ? (
          <Words variant="note" tone="stop-fig">
            {sitesError}
          </Words>
        ) : null}
        {nearest.map((s) => (
          <SiteRow key={s.site_id} site={s} onPress={() => router.push('/stations')} />
        ))}
        {!loading && !sitesError && nearest.length === 0 ? (
          <Words variant="note">No sites are published yet.</Words>
        ) : null}
      </View>

      {driverError ? (
        <Words variant="note" tone="stop-fig" style={styles.foot}>
          {driverError}
        </Words>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: space['2'], marginTop: space['6'] },
  title: { marginTop: space['1'] },
  wallet: {
    marginTop: space['8'],
    paddingTop: space['4'],
    borderTopWidth: StyleSheet.hairlineWidth * 2,
    gap: space['2'],
  },
  action: { marginTop: space['8'] },
  board: { marginTop: space['10'], gap: space['3'] },
  foot: { marginTop: space['6'] },
});
