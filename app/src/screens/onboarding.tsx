import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Pager } from '@/components/bits';
import { Button } from '@/components/button';
import { Dock } from '@/components/chrome';
import { Emblem } from '@/components/emblem';
import { EXAMPLE_KWH, PaneReceipt, PaneSurvey, PaneUnit } from '@/components/panes';
import { Screen } from '@/components/screen';
import { Words } from '@/components/type';
import { useSites } from '@/hooks/use-sites';
import { useTokens } from '@/hooks/use-theme';
import { useTariff } from '@/hooks/use-tariff';
import { ghs } from '@/lib/money';
import { space } from '@/theme';

/**
 * 02 · ONBOARDING — three panes, fifteen seconds, skippable from the first.
 *
 * Each pane leads with the thing itself, drawn: the survey, the unit, the
 * receipt. The pager is three graduations in the dock, immediately above the
 * button that advances it, so cause and effect are in one glance.
 *
 * Pane 1 carries the estate's real free-bay counts and pane 3's cedis are
 * computed from the published tariff — onboarding may not promise a number the
 * rest of the app disagrees with. Where the figure has not arrived, the pane
 * draws a dash rather than a guess.
 */
export function Onboarding() {
  const [pane, setPane] = useState(1);
  const t = useTokens();
  const { tariff } = useTariff();
  const { sites } = useSites();

  const free = [0, 1, 2].map((i) => sites[i]?.free ?? null);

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
        ? `GHS ${ghs(tariff.energy_per_kwh)} per kWh plus a GHS ${ghs(tariff.session_fee)} session fee. Nothing else, and you see the total before you start.`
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
        <View style={styles.head}>
          <Emblem size={28} />
          <View style={styles.grow} />
          {pane < 3 ? (
            <Button label="Skip" tone="quiet" onPress={() => router.replace('/sign-in')} />
          ) : null}
        </View>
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
      {/* the plate: one surface step down, bounded by the drawn rule, with the
          subject drawn on it */}
      <View
        style={[styles.pane, { backgroundColor: t['paper-lo'], borderColor: t['rule-2'] }]}
        accessibilityLabel={
          ['A map of Accra with the free bays at each SPERO station',
           'A SPERO charger with the code printed on it and the cable in its holster',
           'A receipt: energy, session fee and the total in cedis'][pane - 1]
        }
      >
        {pane === 1 ? <PaneSurvey free={free} /> : null}
        {pane === 2 ? <PaneUnit /> : null}
        {pane === 3 ? (
          <PaneReceipt
            kwh={EXAMPLE_KWH}
            perKwh={tariff?.energy_per_kwh ?? null}
            fee={tariff?.session_fee ?? null}
          />
        ) : null}
      </View>

      <Words variant="h1" style={styles.heading}>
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
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    paddingLeft: space['5'],
    paddingRight: space['2'],
  },
  grow: { flex: 1 },
  pane: { height: 300, borderWidth: 1.5, overflow: 'hidden' },
  /* .t-h1 is set solid, which is right for one line and too tight for two.
     Every heading in first run runs to two lines at 372px, so the leading is
     opened here and nowhere else. */
  heading: { marginTop: space['10'], textAlign: 'center', lineHeight: 34.6 },
  copy: { marginTop: space['4'], textAlign: 'center' },
  pager: { alignSelf: 'stretch' },
});
