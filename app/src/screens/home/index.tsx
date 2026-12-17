import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Field } from '@/components/field';
import { Notice } from '@/components/notice';
import { Row } from '@/components/row';
import { Screen } from '@/components/screen';
import { Figure, Label, Words } from '@/components/type';
import { useCharge } from '@/hooks/use-charge';
import { useDriver } from '@/hooks/use-driver';
import { useSites } from '@/hooks/use-sites';
import { useTokens } from '@/hooks/use-theme';
import { ghs, kwh as fmtKwh } from '@/lib/money';
import { space } from '@/theme';

import { SiteRow } from './site-row';

export function Home() {
  const t = useTokens();
  const { driver, wallet, error: driverError } = useDriver();
  const { sites, loading, error: sitesError } = useSites();
  const { charge, open, kwh, stale } = useCharge();

  const nearest = sites.slice(0, 4);
  const freeNow = sites.reduce((n, s) => n + (s.free ?? 0), 0);

  return (
    <Screen act>
      <View style={styles.head}>
        <Label variant="lab">
          {driver?.first_name ? `Hello, ${driver.first_name}` : 'Spero Charge'}
        </Label>
        <Words variant="h1" style={styles.title}>
          {open
            ? 'Your charge is running.'
            : freeNow > 0
              ? `${freeNow} bays free now.`
              : 'Every bay is busy.'}
        </Words>
      </View>

      <View style={[styles.wallet, { borderColor: t.rule }]}>
        <Label variant="lab_sm">Wallet</Label>
        <Figure size="lead" value={ghs(wallet?.balance)} unit="GHS" tone="money" />
        {wallet && wallet.reserved > 0 ? (
          <Words variant="note">{ghs(wallet.reserved)} GHS is held for a charge in progress.</Words>
        ) : null}
      </View>

      {/* A charge already running IS the thing to do. Nothing competes with it. */}
      {open && charge ? (
        <>
          <View style={styles.live}>
            <Label variant="lab_sm">{charge.reference}</Label>
            <Figure
              size="board"
              value={fmtKwh(kwh, 1)}
              unit="kWh so far"
              tone={stale ? 'ink-3' : undefined}
            />
            {stale ? (
              <Words variant="note" tone="caution-fig">
                No reading for a while — this is not live.
              </Words>
            ) : null}
          </View>
          <Field
            label="Back to your charge"
            tone="sun"
            onPress={() => router.push('/charging')}
            style={styles.action}
          />
        </>
      ) : (
        <Field
          label="Find a charger"
          tone="sun"
          onPress={() => router.push('/stations')}
          style={styles.action}
        />
      )}

      <View style={styles.board}>
        <Label variant="lab_i">Nearest sites</Label>
        {loading ? <Words variant="note">Reading the estate…</Words> : null}
        {sitesError ? (
          <Words variant="note" tone="stop-fig">
            {sitesError}
          </Words>
        ) : null}
        {nearest.map((s) => (
          <SiteRow
            key={s.site_id}
            site={s}
            onPress={() =>
              s.code ? router.push({ pathname: '/site/[code]', params: { code: s.code } }) : undefined
            }
          />
        ))}
        {!loading && !sitesError && nearest.length === 0 ? (
          <Words variant="note">No sites are published yet.</Words>
        ) : null}
      </View>

      <View style={styles.board}>
        <Label variant="lab_i">You</Label>
        <Row title="Your charges" note="Receipts and months" onPress={() => router.push('/history')} />
        <Row title="Your garage" note="Cars and range" onPress={() => router.push('/garage')} />
        <Row title="All stations" note="The whole estate" onPress={() => router.push('/stations')} />
      </View>

      {driverError ? (
        <View style={styles.foot}>
          <Notice title="Could not read your account" body={driverError} />
        </View>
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
  live: { marginTop: space['8'], gap: space['2'] },
  action: { marginTop: space['8'] },
  board: { marginTop: space['10'], gap: space['3'] },
  foot: { marginTop: space['6'] },
});
