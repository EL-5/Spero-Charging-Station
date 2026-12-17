import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { BayFlag } from '@/components/bay-flag';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Figure, Label, Words } from '@/components/type';
import { useBay } from '@/hooks/use-bays';
import { useDriver } from '@/hooks/use-driver';
import { startCharge } from '@/lib/functions';
import { ghs } from '@/lib/money';
import { space } from '@/theme';

/**
 * One bay, and the single thing to do with it.
 *
 * Everything that could refuse the charge is decided server-side — the wallet
 * floor by authorise_charge(), the bay's state by v_bays_public, the charger by
 * the gateway. This screen's job is to carry whichever sentence comes back,
 * word for word, because each one implies a different action: top up, wait,
 * move bay, or call someone.
 */
export function Bay({ bayId }: { bayId: string }) {
  const { wallet } = useDriver();
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  // Read the one row. A QR code on a charger lands here directly, so this
  // screen cannot assume the site screen was ever visited.
  const { bay, loading, error } = useBay(bayId);

  async function start() {
    setBusy(true);
    setRefusal(null);

    const r = await startCharge(bayId);

    setBusy(false);
    if (!r.ok) {
      setRefusal(r.reason);
      return;
    }
    router.replace('/charging');
  }

  return (
    <Screen act>
      <View style={styles.head}>
        <Label variant="lab">{bay?.site_name ?? 'Bay'}</Label>
        <Words variant="h1" style={styles.title}>
          Bay {bay?.bay_no ?? ''}
        </Words>
        {bay ? <BayFlag state={bay.public_state} /> : null}
      </View>

      <View style={styles.stats}>
        <View>
          <Label variant="lab_sm">Up to</Label>
          <Figure size="lead" value={bay?.rated_kw ? bay.rated_kw.toFixed(0) : '—'} unit="kW" />
        </View>
        <View>
          <Label variant="lab_sm">Your wallet</Label>
          <Figure size="lead" value={ghs(wallet?.balance)} unit="GHS" tone="money" />
        </View>
      </View>

      <Words variant="note" style={styles.tip}>
        Plug in first if you have not. SPERO starts the charge at the charger — you
        do not need to touch the unit.
      </Words>

      {error ? (
        <View style={styles.problem}>
          <Notice title="Could not read this bay" body={error} />
        </View>
      ) : null}

      {refusal ? (
        <View style={styles.problem}>
          <Notice title="Not started" body={refusal} />
        </View>
      ) : null}

      <Button
        label={busy ? 'Starting…' : 'Start charging'}
        tone="act"
        disabled={busy || loading}
        onPress={start}
        style={styles.action}
      />
      <Button label="Back" tone="line" onPress={() => router.back()} style={styles.second} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: space['2'], marginTop: space['6'] },
  title: { marginTop: space['1'] },
  stats: { flexDirection: 'row', gap: space['10'], marginTop: space['8'] },
  tip: { marginTop: space['6'] },
  problem: { marginTop: space['6'] },
  action: { marginTop: space['10'] },
  second: { marginTop: space['3'] },
});
