import { router } from 'expo-router';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { BayFlag } from '@/components/bay-flag';
import { Group, GroupHead, Lede, ListRow, Tip } from '@/components/bits';
import { Fact } from '@/components/board';
import { Button, ButtonRow } from '@/components/button';
import { Dock, NavBar } from '@/components/chrome';
import { Screen } from '@/components/screen';
import { Label } from '@/components/type';
import { useBays } from '@/hooks/use-bays';
import { useFavourites } from '@/hooks/use-notices';
import { useSites } from '@/hooks/use-sites';
import { useTariff } from '@/hooks/use-tariff';
import { ghs } from '@/lib/money';
import { useWhere } from '@/hooks/use-where';
import { ACCRA_KMH, fmtKm, wayTo } from '@/lib/distance';
import { space } from '@/theme';

/**
 * 06 · STATION DETAILS.
 *
 * The headline figure, the bay bank and the bay list all come from the same
 * query, so the count in the header cannot contradict the rows under it.
 *
 * This screen carries the orange actuator, so every GHS figure on it is
 * demoted to ink by the guard and the mono unit label does the work instead.
 */
export function Site({ code }: { code: string }) {
  const { bays, loading, error, reload } = useBays(code);
  const { sites } = useSites();
  const { at } = useWhere();
  const { tariff } = useTariff();
  const { siteIds, toggle } = useFavourites();

  const site = sites.find((s) => s.code === code);
  const name = bays[0]?.site_name ?? site?.name ?? code;
  const free = bays.filter((b) => b.public_state === 'free').length;
  const ceiling = bays.reduce((m, b) => Math.max(m, b.rated_kw ?? 0), 0);
  const sockets = Array.from(new Set(bays.map((b) => b.standard).filter(Boolean))).join(' · ');

  // Every bay silent is not the same as every bay busy, and the screen must
  // not offer an actuator that cannot possibly work.
  const down = bays.length > 0 && bays.every((b) => b.public_state === 'offline');
  // Declaring the act and painting it must be the same expression, or the
  // guard fires while the bays are still loading. The bay screen proved it.
  const act = bays.length > 0 && !down;
  const saved = site ? siteIds.includes(site.site_id) : false;

  return (
    <Screen
      act={act}
      head={
        <NavBar
          title={name}
          onBack={() => router.back()}
          right={
            site ? (
              <Button
                label={saved ? 'Saved' : 'Save'}
                tone="quiet"
                onPress={() => void toggle(site.site_id)}
              />
            ) : undefined
          }
        />
      }
      refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} />}
      dock={
        <Dock>
          {!act ? (
            <Button
              label={down ? 'Find another station' : 'Reading the bays…'}
              tone="line"
              disabled={!down}
              onPress={down ? () => router.push('/map') : undefined}
            />
          ) : (
            <ButtonRow>
              <View style={styles.half}>
                <Button
                  label="Navigate"
                  tone="line"
                  icon="nav"
                  onPress={() => router.push({ pathname: '/navigate', params: { code } })}
                />
              </View>
              <View style={styles.half}>
                <Button
                  label="Scan &amp; start"
                  tone="act"
                  icon="qr"
                  onPress={() => router.push('/scan')}
                />
              </View>
            </ButtonRow>
          )}
        </Dock>
      }
    >
      <View style={styles.meta}>
        <Label variant="lab">{site?.area ?? code}</Label>
        <Label variant="lab">
          {site?.open_24h
            ? 'Open 24 hours'
            : `${(site?.opens ?? '').slice(0, 5)} – ${(site?.closes ?? '').slice(0, 5)}`}
        </Label>
      </View>

      <Lede
        label={down ? 'All bays offline' : 'Bays free now'}
        value={down ? '0' : `${free}`}
        unit={`/${bays.length}`}
        tone={down ? 'off' : free > 0 ? 'ready' : 'off'}
      />

      <GroupHead title="What it costs" />
      <Group>
        {tariff ? (
          <>
            <Fact label="Tariff" value={ghs(tariff.energy_per_kwh)} unit="GHS / kWh" tone="money" />
            <Fact label="Session fee" value={ghs(tariff.session_fee)} unit="GHS" tone="money" />
            <Fact
              label={`Idle fee after ${tariff.idle_grace_min} min`}
              value={ghs(tariff.idle_per_min)}
              unit="GHS / min"
              tone="money"
            />
          </>
        ) : (
          <Fact label="Tariff" value="—" />
        )}
      </Group>

      <GroupHead title="This site" />
      <Group>
        <Fact label="Fastest bay" value={ceiling ? ceiling.toFixed(0) : '—'} unit="kW" />
        <Fact
          label="Distance"
          value={fmtKm(wayTo(at, site).km)}
          unit={wayTo(at, site).mins != null ? `km · ${wayTo(at, site).mins} min` : 'km'}
        />
        <Fact label="Sockets" value={sockets || '—'} />
        <Fact label="Bays" value={`${bays.length}`} />
      </Group>

      <GroupHead
        title="Bays"
        right={<Label variant="lab">{`${free} of ${bays.length} free`}</Label>}
      />
      <Group>
        {bays.map((b) => (
          <ListRow
            key={b.bay_id}
            icon="plug"
            title={`Bay ${b.bay_no ?? '—'}`}
            sub={`${b.standard ?? '—'} · ${b.rated_kw ?? '—'} kW`}
            accessibilityLabel={`Bay ${b.bay_no}, ${b.public_state}`}
            onPress={() => router.push({ pathname: '/bay/[id]', params: { id: b.bay_id } })}
            right={<BayFlag state={b.public_state} />}
          />
        ))}
      </Group>

      {error ? (
        <View style={styles.gap}>
          <Tip kind="bad" icon="alert">
            {error}
          </Tip>
        </View>
      ) : null}

      <View style={styles.gap}>
        {down ? (
          <Tip kind="bad" icon="alert">
            {`All ${bays.length} bays here stopped answering. Operations has been told. Nothing will start until they are back.`}
          </Tip>
        ) : (
          <Tip icon="card">
            Every bay here takes Mobile Money. You are not charged until you unplug, and the session
            fee is released if power never flows.
          </Tip>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  meta: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: space['3'] },
  half: { flex: 1 },
  gap: { marginTop: space['5'] },
});
