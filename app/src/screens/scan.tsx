import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, TextInput, View } from 'react-native';

import { Flag, Group, GroupHead, ListRow, Tip } from '@/components/bits';
import { Button } from '@/components/button';
import { Dock, NavBar } from '@/components/chrome';
import { Scanner } from '@/components/scanner';
import { Screen } from '@/components/screen';
import { Label, Words } from '@/components/type';
import { useBay } from '@/hooks/use-bays';
import { useTariff } from '@/hooks/use-tariff';
import { useTokens } from '@/hooks/use-theme';
import { bayFromCode, tidyBayId } from '@/lib/bay-code';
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
 *
 * THREE STATES, one screen: looking through the camera, typing the id by hand,
 * and confirming the bay once either of those has produced one. Arriving with a
 * ?bay= parameter (from the map, a site, a saved station) skips straight to the
 * third — picking a bay from a list and then being asked to photograph it would
 * be absurd.
 */
export function Scan() {
  const t = useTokens();
  const { bay: param } = useLocalSearchParams<{ bay?: string }>();

  const [picked, setPicked] = useState<string | null>(param ?? null);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');

  const { bay } = useBay(picked ?? undefined);
  const { tariff } = useTariff();

  const ready = bay?.public_state === 'free';
  const typedBay = bayFromCode(typed);

  /* LOOKING, or TYPING. Both end the same way: a validated bay id and the
     confirmation below. Neither navigates on its own — the driver sees which
     bay they landed on and presses Start themselves, because a scanner that
     starts charging the instant it reads a sticker is a scanner that charges
     the wrong car. */
  if (!picked) {
    return (
      <Screen
        head={
          <NavBar
            title={typing ? 'Type the bay ID' : 'Scan the bay'}
            onBack={() => (typing ? setTyping(false) : router.back())}
          />
        }
        dock={
          typing ? (
            <Dock>
              <Button
                label="Continue"
                tone="ink"
                disabled={!typedBay}
                onPress={() => typedBay && setPicked(typedBay)}
              />
              <View style={styles.centre}>
                <Button label="Use the camera" tone="quiet" onPress={() => setTyping(false)} />
              </View>
            </Dock>
          ) : (
            <Dock>
              <View style={styles.centre}>
                <Button
                  label="Type the bay ID instead"
                  tone="quiet"
                  onPress={() => setTyping(true)}
                />
              </View>
            </Dock>
          )
        }
      >
        <Tip icon="plug">
          Plug the cable into your car first. Push it in until it clicks and the car holds it.
          Scanning before the cable is in will not start anything.
        </Tip>

        {typing ? (
          <View style={styles.gap}>
            <Label variant="lab">Bay ID</Label>
            <TextInput
              value={typed}
              onChangeText={(v) => setTyped(tidyBayId(v))}
              placeholder="SPR-ACC-01"
              placeholderTextColor={t['ink-dis']}
              autoCapitalize="characters"
              autoCorrect={false}
              autoFocus
              maxLength={12}
              style={[styles.entry, { color: t.ink, borderBottomColor: t['rule-2'] }]}
              accessibilityLabel="Bay ID, as printed under the code"
              onSubmitEditing={() => typedBay && setPicked(typedBay)}
            />
            <Words variant="note" style={styles.under}>
              It is printed under the square code on the front of the unit, in the same ink —
              three letters for the station and two digits for the bay.
            </Words>
          </View>
        ) : (
          <>
            <Scanner onCode={setPicked} onNoCamera={() => setTyping(true)} />
            <Words variant="note" style={styles.under}>
              The code is printed on the front of the unit, above the cable holster. Hold the
              phone about a hand&apos;s width away. It reads in sunlight.
            </Words>
            {/* The Simulator has no camera hardware, so the viewfinder sits
                black there and nothing will ever be read. Saying so costs one
                line and saves whoever is testing from concluding the scanner
                is broken. */}
            <Words variant="note" style={styles.under}>
              On the iOS Simulator there is no camera, so this stays dark — type the bay ID
              instead.
            </Words>
          </>
        )}
      </Screen>
    );
  }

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
                  router.push({ pathname: '/starting', params: { bay: picked } })
                }
              />
              <View style={styles.centre}>
                <Button
                  label="Scan a different bay"
                  tone="quiet"
                  onPress={() => {
                    setPicked(null);
                    setTyped('');
                    setTyping(false);
                  }}
                />
              </View>
            </>
          ) : (
            <Button
              label="Scan a different bay"
              tone="line"
              onPress={() => {
                setPicked(null);
                setTyped('');
                setTyping(false);
              }}
            />
          )}
        </Dock>
      }
    >
      <Tip icon="plug">
        Plug the cable into your car first. Push it in until it clicks and the car holds it. Scanning
        before the cable is in will not start anything.
      </Tip>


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



const styles = StyleSheet.create({
  entry: {
    fontFamily: 'AzeretMono_700Bold',
    fontSize: 30,
    letterSpacing: 2,
    paddingVertical: space['3'],
    borderBottomWidth: 2,
    marginTop: space['2'],
  },
  under: { marginTop: space['3'] },
  gap: { marginTop: space['5'] },
  centre: { flexDirection: 'row', justifyContent: 'center' },
});
