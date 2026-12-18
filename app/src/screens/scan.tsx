import { useEffect, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';

import { Flag, Group, GroupHead, ListRow, Tip } from '@/components/bits';
import { Button } from '@/components/button';
import { Dock, NavBar } from '@/components/chrome';
import { Icon } from '@/components/icon';
import { Screen } from '@/components/screen';
import { Words } from '@/components/type';
import { useBay } from '@/hooks/use-bays';
import { useTariff } from '@/hooks/use-tariff';
import { useTokens } from '@/hooks/use-theme';
import { ghs } from '@/lib/money';
import { space } from '@/theme';

/**
 * 08 · SCAN & START.
 *
 * The viewfinder is not the first thing on this screen. The first thing is the
 * instruction before it: the cable goes into the car. Scanning before the cable
 * is in starts nothing, and a driver who learns that from a failure learns it
 * expensively.
 *
 * It leads to STARTING, never straight to a live session — nothing here knows
 * whether the charger will answer.
 */
export function Scan() {
  const t = useTokens();
  const { bay: bayId } = useLocalSearchParams<{ bay?: string }>();
  const { bay } = useBay(bayId);
  const { tariff } = useTariff();

  const ready = bay?.public_state === 'free';

  return (
    <Screen
      act={ready}
      head={<NavBar title="Scan the bay" onBack={() => router.back()} />}
      dock={
        <Dock>
          {ready ? (
            <>
              <Button
                label="Start charging"
                tone="act"
                sub={tariff ? `${ghs(tariff.energy_per_kwh)} GHS / kWh` : undefined}
                onPress={() =>
                  router.push({ pathname: '/starting', params: { bay: bayId ?? '' } })
                }
              />
              <View style={styles.centre}>
                <Button label="Type the bay ID instead" tone="quiet" onPress={() => router.back()} />
              </View>
            </>
          ) : (
            <Button label="Find another bay" tone="line" onPress={() => router.back()} />
          )}
        </Dock>
      }
    >
      <Tip icon="plug">
        Plug the cable into your car first. Push it in until it clicks and the car holds it. Scanning
        before the cable is in will not start anything.
      </Tip>

      <View
        style={[styles.viewfinder, { borderColor: t['rule-2'], backgroundColor: t['paper-lo'] }]}
        accessibilityRole="image"
        accessibilityLabel="Camera viewfinder. Point it at the code on the front of the unit."
      >
        <Icon name="qr" size={120} color={t['ink-3']} />
        <View style={[styles.corner, styles.tl, { borderColor: t.ink }]} />
        <View style={[styles.corner, styles.tr, { borderColor: t.ink }]} />
        <View style={[styles.corner, styles.bl, { borderColor: t.ink }]} />
        <View style={[styles.corner, styles.br, { borderColor: t.ink }]} />
        <Sweep colour={t.ink} />
      </View>
      <Words variant="note" style={styles.under}>
        The code is printed on the front of the unit, above the cable holster. Hold the phone about a
        hand&apos;s width away. It reads in sunlight.
      </Words>

      <GroupHead title="The bay you picked" />
      <Group>
        <ListRow
          icon="plug"
          title={bay ? `Bay ${bay.bay_no} · ${bay.site_name}` : 'No bay chosen'}
          sub={bay ? `${bay.bay_id} · ${bay.standard} · ${bay.rated_kw} kW` : null}
          right={
            bay ? (
              <Flag kind={ready ? 'ok' : 'off'}>{ready ? 'Free' : 'Not answering'}</Flag>
            ) : undefined
          }
        />
      </Group>

      {bay && !ready ? (
        <View style={styles.gap}>
          <Tip kind="bad" icon="alert">
            {`Bay ${bay.bay_no} is ${bay.public_state}. Scanning its code will not start a session — pick another bay.`}
          </Tip>
        </View>
      ) : null}

      {tariff ? (
        <View style={styles.gap}>
          <Words variant="note">
            {`GHS ${ghs(tariff.energy_per_kwh)} a kWh plus a GHS ${ghs(tariff.session_fee)} session fee. Idle time is charged at GHS ${ghs(tariff.idle_per_min)} per minute, ${tariff.idle_grace_min} minutes after your car stops drawing.`}
          </Words>
        </View>
      ) : null}
    </Screen>
  );
}


/* ── the sweep ────────────────────────────────────────────────────────
   One graduation travelling the frame, capped at both ends the way every
   other graduation in this product is. A camera has no component in this
   system, so the viewfinder is built from the ones it does have; this is
   the only thing on the screen that moves, and it stops moving for anyone
   who has asked the phone for less motion. */

function Sweep({ colour }: { colour: string }) {
  const [h, setH] = useState(0);
  const [still, setStill] = useState(false);
  const y = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((r) => {
      if (live) setStill(r);
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (still || !h) return undefined;
    const leg = (to: number) =>
      Animated.timing(y, {
        toValue: to,
        duration: 1300,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      });
    const loop = Animated.loop(Animated.sequence([leg(1), leg(0)]));
    loop.start();
    return () => loop.stop();
  }, [still, h, y]);

  const top = h * 0.08;
  const travel = h * 0.84;

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={(e) => setH(e.nativeEvent.layout.height)}
    >
      <Animated.View
        style={[
          styles.sweep,
          { backgroundColor: colour, top: still ? h / 2 : top },
          still ? null : { transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [0, travel] }) }] },
        ]}
      >
        <View style={[styles.sweepCap, styles.capL, { backgroundColor: colour }]} />
        <View style={[styles.sweepCap, styles.capR, { backgroundColor: colour }]} />
      </Animated.View>
    </View>
  );
}

const CORNER = 26;

const styles = StyleSheet.create({
  sweep: { position: 'absolute', left: 0, right: 0, height: 2 },
  sweepCap: { position: 'absolute', top: -4, width: 2, height: 10 },
  capL: { left: 0 },
  capR: { right: 0 },
  viewfinder: {
    marginTop: space['6'],
    aspectRatio: 1,
    borderWidth: StyleSheet.hairlineWidth * 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  corner: { position: 'absolute', width: CORNER, height: CORNER, borderWidth: 2 },
  tl: { top: -1, left: -1, borderRightWidth: 0, borderBottomWidth: 0 },
  tr: { top: -1, right: -1, borderLeftWidth: 0, borderBottomWidth: 0 },
  bl: { bottom: -1, left: -1, borderRightWidth: 0, borderTopWidth: 0 },
  br: { bottom: -1, right: -1, borderLeftWidth: 0, borderTopWidth: 0 },
  under: { marginTop: space['3'] },
  gap: { marginTop: space['5'] },
  centre: { flexDirection: 'row', justifyContent: 'center' },
});
