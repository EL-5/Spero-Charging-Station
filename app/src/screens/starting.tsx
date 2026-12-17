import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Group, GroupHead, SplitAct, Tip } from '@/components/bits';
import { Fact } from '@/components/board';
import { Button } from '@/components/button';
import { Dock, NavBar } from '@/components/chrome';
import { Icon } from '@/components/icon';
import { Scale } from '@/components/scale';
import { Screen } from '@/components/screen';
import { Label, Words } from '@/components/type';
import { useBay } from '@/hooks/use-bays';
import { useCharge } from '@/hooks/use-charge';
import { useTariff } from '@/hooks/use-tariff';
import { useTokens } from '@/hooks/use-theme';
import { startCharge } from '@/lib/functions';
import { ghs } from '@/lib/money';
import { space } from '@/theme';

/**
 * 08b · STARTING — the handshake, made visible.
 *
 * There used to be nothing between pressing start and a live session, which is
 * the worst place in the product to leave a driver guessing. Four named things
 * have to happen, and the instrument is BLANK until the car reports: the track
 * with its graduations and no fill, and a dash where the reading will be.
 *
 * Nothing on this screen says a session is live.
 */
type StepState = 'done' | 'now' | 'wait' | 'bad';

export function Starting() {
  const t = useTokens();
  const { bay: bayId } = useLocalSearchParams<{ bay?: string }>();
  const { bay } = useBay(bayId);
  const { tariff } = useTariff();
  const { charge, open, reload } = useCharge();

  const [answered, setAnswered] = useState<StepState>('now');
  const [refusal, setRefusal] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);

  // Ask once, then watch. The session appears when the gateway reports it, not
  // when this screen decides it should.
  useEffect(() => {
    let live = true;
    if (!bayId) return;
    void startCharge(bayId).then((r) => {
      if (!live) return;
      if (!r.ok) {
        setAnswered('bad');
        setRefusal(r.reason);
        return;
      }
      setAnswered('done');
    });
    return () => {
      live = false;
    };
  }, [bayId]);

  useEffect(() => {
    const poll = setInterval(() => void reload(), 5000);
    const t30 = setTimeout(() => setSlow(true), 30000);
    return () => {
      clearInterval(poll);
      clearTimeout(t30);
    };
  }, [reload]);

  useEffect(() => {
    if (open && charge) router.replace('/charging');
  }, [open, charge]);

  const steps: [StepState, string, string][] = [
    [
      answered,
      'Charger answered',
      refusal ?? (bay ? `${bay.bay_id} was asked to start.` : 'Waiting for the charger.'),
    ],
    [
      answered === 'done' ? 'done' : 'wait',
      'Cable locked in the car',
      'Your car has latched the connector. It will not let go until charging stops.',
    ],
    [
      answered === 'done' ? 'now' : 'wait',
      'Session opened',
      'SPERO records the charge against your account the moment the bay reports it.',
    ],
    [
      open ? 'done' : 'wait',
      'Power flowing',
      'The bay closes its contactor, then your car starts drawing.',
    ],
  ];

  return (
    <Screen
      head={<NavBar title="Starting" onBack={() => router.back()} />}
      dock={
        <Dock>
          <Button
            label="Open the session"
            tone="ink"
            disabled={!open}
            onPress={() => router.replace('/charging')}
          />
          <Words variant="note" style={styles.centre}>
            This opens by itself the moment power flows. Keep the cable in until it does.
          </Words>
        </Dock>
      }
    >
      <View style={styles.lede}>
        <Label variant="lab">State of charge · not reported yet</Label>
      </View>
      <Scale value={0} setpoint={null} state="idle" label="No reading yet" />
      <Words variant="note" style={styles.under}>
        The gauge stays blank until your car tells the bay how full it is. That is the third thing on
        the list below.
      </Words>

      <GroupHead title="Handshake" right={<Label variant="lab">4 steps</Label>} />
      <View style={[styles.steps, { borderTopColor: t['rule-2'] }]}>
        {steps.map(([state, title, sub], i) => (
          <View key={title} style={styles.step}>
            <View
              style={[
                styles.pip,
                {
                  borderColor: state === 'bad' ? t.stop : state === 'wait' ? t['rule-2'] : t.ink,
                  backgroundColor: state === 'done' ? t.ink : 'transparent',
                },
              ]}
            >
              {state === 'done' ? (
                <Icon name="check" size={12} color={t.paper} />
              ) : (
                <Label
                  variant="lab_sm"
                  style={{ color: state === 'bad' ? t['stop-fig'] : t['ink-3'] }}
                >
                  {`${i + 1}`}
                </Label>
              )}
            </View>
            <View style={styles.stepBody}>
              <Words variant="h3" tone={state === 'wait' ? 'ink-dis' : 'ink'}>
                {title}
              </Words>
              <Words variant="note" tone={state === 'bad' ? 'stop-fig' : 'ink-3'}>
                {sub}
              </Words>
            </View>
          </View>
        ))}
      </View>

      <GroupHead title="Where it is starting" />
      <Group>
        <Fact label="Station" value={bay?.site_name ?? '—'} />
        <Fact label="Bay" value={bay ? `${bay.bay_no} · ${bay.standard}` : '—'} />
        {tariff ? (
          <Fact label="Session fee" value={ghs(tariff.session_fee)} unit="GHS" tone="money" />
        ) : null}
      </Group>

      {slow && !open ? (
        <View style={styles.gap}>
          <Tip kind="warn" icon="clock">
            Nothing has moved for 30 seconds. Unplug the cable, plug it back in and scan the code
            again. You are not charged for a start that never happened.
          </Tip>
        </View>
      ) : null}

      <View style={styles.gap}>
        <SplitAct
          left="Scan again"
          right="Cancel"
          onLeft={() => router.replace({ pathname: '/scan', params: { bay: bayId ?? '' } })}
          onRight={() => router.replace('/home')}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  lede: { paddingVertical: space['4'] },
  under: { marginTop: space['3'] },
  steps: { borderTopWidth: StyleSheet.hairlineWidth * 2 },
  step: { flexDirection: 'row', gap: space['3'], paddingVertical: space['4'] },
  pip: {
    width: 24,
    height: 24,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBody: { flex: 1, gap: space['1'] },
  gap: { marginTop: space['5'] },
  centre: { textAlign: 'center' },
});
