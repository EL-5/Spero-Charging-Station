import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Pager } from '@/components/bits';
import { Button } from '@/components/button';
import { Dock, NavBar } from '@/components/chrome';
import { Screen } from '@/components/screen';
import { Words } from '@/components/type';
import { useTariff } from '@/hooks/use-tariff';
import { ghs } from '@/lib/money';
import { space } from '@/theme';

/**
 * 02 · ONBOARDING — three panes, fifteen seconds, skippable from the first.
 *
 * Pane 3's figures come from the published tariff, not from a constant:
 * onboarding may not promise a price the rest of the app disagrees with.
 */
export function Onboarding() {
  const [pane, setPane] = useState(1);
  const { tariff } = useTariff();

  const PANES: [string, string, string][] = [
    [
      'Charge anywhere in Accra',
      'See every SPERO charger, which bays are free right now, and how far away they are.',
      'Next',
    ],
    [
      'Start with your phone',
      'Plug in, scan the code on the charger, and power starts. No card, no attendant.',
      'Next',
    ],
    [
      'Pay with MoMo',
      tariff
        ? `${ghs(tariff.energy_per_kwh)} per kWh plus a ${ghs(tariff.session_fee)} session fee. Nothing else, and you see the total before you start.`
        : 'You see the total before you start, and nothing is taken until you unplug.',
      'Get started',
    ],
  ];

  const [head, body, cta] = PANES[pane - 1];

  function next() {
    if (pane < 3) {
      setPane(pane + 1);
      return;
    }
    router.replace('/sign-in');
  }

  return (
    <Screen
      head={
        <NavBar
          right={
            pane < 3 ? (
              <Button label="Skip" tone="quiet" onPress={() => router.replace('/sign-in')} />
            ) : undefined
          }
        />
      }
      dock={
        <Dock>
          <View style={styles.pager}>
            <Pager of={3} at={pane} />
          </View>
          <Button label={cta} tone="ink" onPress={next} />
        </Dock>
      }
      style={styles.body}
    >
      <Words variant="h1" style={styles.head}>
        {head}
      </Words>
      <Words variant="body" style={styles.copy}>
        {body}
      </Words>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flexGrow: 1, justifyContent: 'center' },
  head: { textAlign: 'center' },
  copy: { marginTop: space['4'], textAlign: 'center' },
  pager: { alignItems: 'center' },
});
