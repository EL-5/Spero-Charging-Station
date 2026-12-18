import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Flag, Group, GroupHead, Lede, ListRow, SplitAct, Tip } from '@/components/bits';
import { Fact, StatLine } from '@/components/board';
import { Button } from '@/components/button';
import { Car } from '@/components/car';
import { IconButton, NavBar, TabBar } from '@/components/chrome';
import { Screen } from '@/components/screen';
import { Slider } from '@/components/slider';
import { Label, Words } from '@/components/type';
import { useChargeLimit } from '@/hooks/use-charge-limit';
import { useTokens } from '@/hooks/use-theme';
import { fitsTheEstate, useGarage, type CatalogueCar } from '@/hooks/use-vehicles';
import { TAP, space } from '@/theme';

/**
 * 13 · GARAGE — the car every estimate in the app comes from.
 *
 * So the car is the screen, and the figure over it is the one a driver
 * actually feels: usable battery × real-world efficiency = kilometres on a
 * full charge. Every minute and every kilometre anywhere in this product is
 * derived from the two numbers printed under that drawing, and the tip says so
 * in one sentence.
 *
 * The charge limit lives here and on the session screen and writes the same
 * value, so moving it here moves home's datum with it.
 */
export function Garage() {
  const t = useTokens();
  const { vehicles, catalogue, loading, error, add } = useGarage();
  const { limit, setLimit, commit } = useChargeLimit();

  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<CatalogueCar | null>(null);
  const [plate, setPlate] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const car = vehicles.find((v) => v.is_default) ?? vehicles[0];
  const others = vehicles.filter((v) => v !== car);
  const range = car ? Math.round(car.usable_kwh * car.km_per_kwh) : null;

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

  /* ── choosing a car ───────────────────────────────────────────────── */
  if (picking) {
    const dead = chosen && !fitsTheEstate(chosen.standard);
    return (
      <Screen
        head={
          <NavBar
            title={chosen ? `${chosen.make} ${chosen.model}` : 'Add a vehicle'}
            onBack={() => (chosen ? setChosen(null) : setPicking(false))}
          />
        }
        dock={
          chosen ? (
            <View style={styles.dockPad}>
              <Button
                label={busy ? 'Adding…' : 'Add this car'}
                tone={dead ? 'line' : 'ink'}
                loading={busy}
                onPress={save}
              />
            </View>
          ) : undefined
        }
      >
        {!chosen ? (
          <>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search make or model"
              placeholderTextColor={t['ink-3']}
              accessibilityLabel="Search the catalogue"
              style={[
                styles.search,
                { color: t.ink, backgroundColor: t['paper-hi'], borderBottomColor: t['rule-2'] },
              ]}
            />
            <Group>
              {matches.map((c) => (
                <ListRow
                  key={c.id}
                  icon="car"
                  title={`${c.make} ${c.model}`}
                  sub={`${c.standard} · ${c.usable_kwh} kWh · ${c.km_per_kwh} km/kWh`}
                  onPress={() => setChosen(c)}
                  right={
                    fitsTheEstate(c.standard) ? undefined : (
                      <Label variant="lab_sm" tone="caution-fig">
                        No SPERO bay
                      </Label>
                    )
                  }
                />
              ))}
            </Group>
            {matches.length === 0 ? (
              <Words variant="note" style={styles.gap}>{`Nothing matches “${query}”.`}</Words>
            ) : null}
          </>
        ) : (
          <>
            <View style={styles.carbed}>
              <Car width={260} />
            </View>
            <Lede
              label="Km on a full battery"
              value={`${Math.round(chosen.usable_kwh * chosen.km_per_kwh)}`}
            />
            <StatLine
              items={[
                { value: `${chosen.usable_kwh}`, unit: 'kWh usable' },
                { value: chosen.standard },
                { value: `${chosen.km_per_kwh}`, unit: 'km / kWh' },
              ]}
            />

            {dead ? (
              <View style={styles.gap}>
                <Tip kind="warn" icon="alert">
                  {`Every bay in the estate is CCS2 and this ${chosen.make} is ${chosen.standard}. You can keep it in your garage, but you will not be able to charge it on this network.`}
                </Tip>
              </View>
            ) : null}

            <View style={styles.input}>
              <Label variant="lab">Number plate (optional)</Label>
              <TextInput
                value={plate}
                onChangeText={setPlate}
                placeholder="GR 4821-24"
                placeholderTextColor={t['ink-3']}
                autoCapitalize="characters"
                accessibilityLabel="Number plate"
                style={[
                  styles.search,
                  {
                    color: t.ink,
                    backgroundColor: t['paper-hi'],
                    borderBottomColor: t['rule-2'],
                    fontFamily: 'AzeretMono_500Medium',
                  },
                ]}
              />
            </View>

            {problem ? (
              <View style={styles.gap}>
                <Tip kind="bad" icon="alert">
                  {problem}
                </Tip>
              </View>
            ) : null}
          </>
        )}
      </Screen>
    );
  }

  /* ── the garage ───────────────────────────────────────────────────── */
  if (!car && !loading) {
    return (
      <Screen
        head={<NavBar title="My vehicles" onBack={() => router.back()} />}
        tabs={<TabBar />}
      >
        <View style={styles.empty}>
          <Car width={220} />
          <Words variant="h2">No vehicle yet</Words>
          <Words variant="body" style={styles.centre}>
            Add your car and SPERO can tell you how long a charge will take and how far it gets
            you. You can charge without one.
          </Words>
          <View style={styles.emptyAction}>
            <Button label="Add a vehicle" tone="ink" icon="plus" onPress={() => setPicking(true)} />
          </View>
        </View>
        <View style={styles.gap}>
          <Tip kind="warn" icon="info">
            Without a car, every screen that shows km or minutes falls back to kWh and cedis only.
            That is the whole cost of skipping this.
          </Tip>
        </View>
      </Screen>
    );
  }

  return (
    <Screen
      head={
        <NavBar
          title="My vehicles"
          onBack={() => router.back()}
          right={<IconButton name="plus" label="Add a vehicle" onPress={() => setPicking(true)} />}
        />
      }
      tabs={<TabBar />}
    >
      <View style={styles.nameRow}>
        <Words variant="h2" numberOfLines={1}>
          {car ? (car.nickname ?? `${car.make} ${car.model}`) : '—'}
        </Words>
        <Flag kind="ok">Default</Flag>
      </View>

      <View style={styles.carbed}>
        <Car width={260} />
      </View>

      <Lede label="Km on a full battery" value={range != null ? `${range}` : '—'} />
      {car ? (
        <StatLine
          items={[
            { value: `${car.usable_kwh}`, unit: 'kWh usable' },
            { value: car.standard },
            { value: `${car.km_per_kwh}`, unit: 'km / kWh' },
          ]}
        />
      ) : null}

      <GroupHead title="On the road" />
      <Group>
        <Fact label="Number plate" value={car?.plate ?? '—'} />
        <Fact label="Socket" value={car?.standard ?? '—'} />
      </Group>
      <SplitAct left="Edit" right="Remove" destructive />

      <GroupHead title="Charge limit" right={<Label variant="lab">Used everywhere</Label>} />
      <Slider value={limit} onChange={setLimit} onCommit={commit} />
      <Words variant="note" style={styles.under}>
        {car
          ? `We stop telling you to keep waiting at this point. You can change it during any charge. At ${limit}% this car holds ${((car.usable_kwh * limit) / 100).toFixed(1)} kWh, about ${Math.round((car.usable_kwh * limit * car.km_per_kwh) / 100)} km.`
          : 'We stop telling you to keep waiting at this point. You can change it during any charge.'}
      </Words>

      {others.length ? (
        <>
          <GroupHead title="Other vehicles" />
          <Group>
            {others.map((o) => (
              <ListRow
                key={o.id}
                icon="car"
                title={o.nickname ?? `${o.make} ${o.model}`}
                sub={`${o.usable_kwh} kWh · ${o.standard}`}
                right={<Label variant="lab_sm">Make default</Label>}
              />
            ))}
          </Group>
        </>
      ) : null}

      <View style={styles.gap}>
        <Button label="Add a vehicle" tone="line" icon="plus" onPress={() => setPicking(true)} />
      </View>

      {error ? (
        <View style={styles.gap}>
          <Tip kind="bad" icon="alert">
            {error}
          </Tip>
        </View>
      ) : null}

      <View style={styles.gap}>
        <Tip icon="info">
          We use the battery size and the connector to work out your range and how long a charge
          will take. Nothing else.
        </Tip>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space['4'],
    paddingTop: space['2'],
    paddingBottom: space['4'],
  },
  carbed: { alignItems: 'center', paddingVertical: space['4'] },
  search: {
    minHeight: TAP + space['2'],
    paddingHorizontal: space['4'],
    borderBottomWidth: 2,
    fontFamily: 'Archivo_400Regular',
    fontSize: 16,
    marginBottom: space['5'],
  },
  input: { gap: space['2'], marginTop: space['6'] },
  empty: { alignItems: 'center', gap: space['3'], marginTop: space['8'] },
  emptyAction: { width: '100%', maxWidth: 260, marginTop: space['4'] },
  centre: { textAlign: 'center' },
  under: { marginTop: space['2'] },
  gap: { marginTop: space['5'] },
  dockPad: { paddingHorizontal: space.gutter, paddingBottom: space['5'], paddingTop: space['3'] },
});
