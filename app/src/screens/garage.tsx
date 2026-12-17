import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { Row } from '@/components/row';
import { Screen } from '@/components/screen';
import { Figure, Label, Words } from '@/components/type';
import { fitsTheEstate, useGarage, type CatalogueCar } from '@/hooks/use-vehicles';
import { useTokens } from '@/hooks/use-theme';
import { TAP, radius, space } from '@/theme';

/**
 * The garage. Picking a car sets the range estimate shown during a charge, and
 * — more importantly — it is where a driver finds out that this network cannot
 * charge their car at all.
 *
 * Every SPERO bay is CCS2. A CHAdeMO or AC-only car is a dead end, and saying
 * so here is far kinder than letting someone drive to Tema to find out.
 */
export function Garage() {
  const t = useTokens();
  const { vehicles, catalogue, loading, error, add } = useGarage();
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<CatalogueCar | null>(null);
  const [plate, setPlate] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return catalogue;
    return catalogue.filter((c) => `${c.make} ${c.model}`.toLowerCase().includes(q));
  }, [catalogue, query]);

  async function save() {
    if (!chosen) return;
    setBusy(true);
    setProblem(null);
    const failed = await add(chosen, plate);
    setBusy(false);
    if (failed) {
      setProblem(failed);
      return;
    }
    setPicking(false);
    setChosen(null);
    setPlate('');
    setQuery('');
  }

  // ── choosing ──────────────────────────────────────────────────────────
  if (picking) {
    const dead = chosen && !fitsTheEstate(chosen.standard);

    return (
      <Screen act={Boolean(chosen) && !dead}>
        <View style={styles.head}>
          <Label variant="lab">Add a car</Label>
          <Words variant="h1" style={styles.title}>
            {chosen ? `${chosen.make} ${chosen.model}` : 'Which car?'}
          </Words>
        </View>

        {!chosen ? (
          <>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search make or model"
              placeholderTextColor={t['ink-dis']}
              accessibilityLabel="Search the catalogue"
              style={[
                styles.input,
                { color: t.ink, backgroundColor: t['paper-hi'], borderColor: t.rule },
              ]}
            />
            <View style={styles.board}>
              {matches.map((c) => (
                <Row
                  key={c.id}
                  title={`${c.make} ${c.model}`}
                  note={`${c.standard} · ${c.usable_kwh} kWh`}
                  onPress={() => setChosen(c)}
                  right={
                    fitsTheEstate(c.standard) ? null : (
                      <Label variant="lab_sm" tone="caution-fig">
                        No SPERO bay
                      </Label>
                    )
                  }
                />
              ))}
              {matches.length === 0 ? (
                <Words variant="note">Nothing matches “{query}”.</Words>
              ) : null}
            </View>
          </>
        ) : (
          <>
            <View style={styles.spec}>
              <View>
                <Label variant="lab_sm">Usable battery</Label>
                <Figure size="board" value={chosen.usable_kwh.toFixed(1)} unit="kWh" />
              </View>
              <View>
                <Label variant="lab_sm">Real-world</Label>
                <Figure size="board" value={chosen.km_per_kwh.toFixed(1)} unit="km/kWh" />
              </View>
              <View>
                <Label variant="lab_sm">Socket</Label>
                <Figure size="board" value={chosen.standard} />
              </View>
            </View>

            {dead ? (
              <View style={styles.problem}>
                <Notice
                  kind="caution"
                  title="No SPERO bay fits this car"
                  body={`Every bay in the estate is CCS2 and this ${chosen.make} is ${chosen.standard}. You can keep it in your garage, but you will not be able to charge it on this network.`}
                />
              </View>
            ) : null}

            <View style={styles.form}>
              <Label variant="lab_sm">Number plate (optional)</Label>
              <TextInput
                value={plate}
                onChangeText={setPlate}
                placeholder="GR 4821-24"
                placeholderTextColor={t['ink-dis']}
                autoCapitalize="characters"
                accessibilityLabel="Number plate"
                style={[
                  styles.input,
                  {
                    color: t.ink,
                    backgroundColor: t['paper-hi'],
                    borderColor: t.rule,
                    fontFamily: 'AzeretMono_500Medium',
                  },
                ]}
              />
            </View>

            {problem ? (
              <View style={styles.problem}>
                <Notice title="Not added" body={problem} />
              </View>
            ) : null}

            <Button
              label={busy ? 'Adding…' : 'Add this car'}
              tone={dead ? 'line' : 'ink'}
              disabled={busy}
              onPress={save}
              style={styles.action}
            />
            <Button
              label="Pick another"
              tone="quiet"
              onPress={() => setChosen(null)}
              style={styles.second}
            />
          </>
        )}
      </Screen>
    );
  }

  // ── the garage itself ─────────────────────────────────────────────────
  return (
    <Screen act>
      <View style={styles.head}>
        <Label variant="lab">Your garage</Label>
        <Words variant="h1" style={styles.title}>
          {vehicles.length === 0
            ? 'No car yet.'
            : `${vehicles.length} ${vehicles.length === 1 ? 'car' : 'cars'}.`}
        </Words>
        {vehicles.length === 0 ? (
          <Words variant="body">
            Adding your car lets SPERO show how far a charge will take you.
          </Words>
        ) : null}
      </View>

      {error ? (
        <View style={styles.problem}>
          <Notice title="Could not read your garage" body={error} />
        </View>
      ) : null}

      <View style={styles.board}>
        {loading ? <Words variant="note">Reading…</Words> : null}
        {vehicles.map((v) => (
          <Row
            key={v.id}
            title={v.nickname ?? `${v.make} ${v.model}`}
            note={[v.plate, `${v.standard} · ${v.usable_kwh} kWh`].filter(Boolean).join(' · ')}
            right={
              fitsTheEstate(v.standard) ? (
                v.is_default ? (
                  <Label variant="lab_sm" tone="ready">
                    Default
                  </Label>
                ) : null
              ) : (
                <Label variant="lab_sm" tone="caution-fig">
                  No SPERO bay
                </Label>
              )
            }
          />
        ))}
      </View>

      <Button label="Add a car" tone="ink" onPress={() => setPicking(true)} style={styles.action} />
      <Button label="Done" tone="quiet" onPress={() => router.replace('/home')} style={styles.second} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: space['2'], marginTop: space['6'] },
  title: { marginTop: space['1'] },
  input: {
    minHeight: TAP + space['2'],
    borderRadius: radius['r-tap'],
    borderWidth: StyleSheet.hairlineWidth * 2,
    paddingHorizontal: space['5'],
    fontFamily: 'Archivo_400Regular',
    fontSize: 16,
    marginTop: space['6'],
  },
  spec: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: space['4'],
    marginTop: space['8'],
  },
  form: { gap: space['2'], marginTop: space['8'] },
  board: { marginTop: space['6'] },
  problem: { marginTop: space['6'] },
  action: { marginTop: space['8'] },
  second: { marginTop: space['3'] },
});
