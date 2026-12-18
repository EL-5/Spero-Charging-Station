import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Group, GroupHead, Lede, SplitAct, Tip } from '@/components/bits';
import { Fact } from '@/components/board';
import { Button } from '@/components/button';
import { Dock, NavBar } from '@/components/chrome';
import { Screen } from '@/components/screen';
import { Words } from '@/components/type';
import { Plot } from '@/components/plot';
import { useBays } from '@/hooks/use-bays';
import { useSites } from '@/hooks/use-sites';
import { useTariff } from '@/hooks/use-tariff';
import { ghs } from '@/lib/money';
import { useWhere } from '@/hooks/use-where';
import { ACCRA_KMH, fmtKm, wayTo } from '@/lib/distance';
import { space } from '@/theme';

/** Accra traffic averages about this. A route engine would know better. */

function hhmm(d: Date): string {
  return d.toLocaleTimeString('en-GH', { hour: '2-digit', minute: '2-digit', hour12: false });
}

/**
 * 06b · GETTING THERE — honest about what it is.
 *
 * SPERO does not drive. There is no route engine behind this, so the screen
 * states only what it actually knows, and says plainly where the number comes
 * from. Nothing here is live, so there is no green on this screen at all.
 */
export function Navigate() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const { sites } = useSites();
  const { bays } = useBays(code);
  const { tariff } = useTariff();

  const site = sites.find((s) => s.code === code);
  const free = bays.filter((b) => b.public_state === 'free').length;

  /* THE ONLY TWO DERIVED FIGURES IN THE PRODUCT. There is no routing service
     here: the distance is the straight line, and the time is that line at the
     speed Accra actually moves — which the screen states, so nobody mistakes
     it for a route. Either end being unknown gives dashes, not a guess. */
  const { at, denied } = useWhere();
  const { km, mins } = wayTo(at, site);
  const positioned = site?.lat != null && site?.lon != null;

  return (
    <Screen
      head={<NavBar title="Getting there" onBack={() => router.back()} />}
      dock={
        <Dock>
          <Button
            label="I am here — scan the bay"
            tone="ink"
            icon="qr"
            onPress={() => router.push('/scan')}
          />
        </Dock>
      }
    >
      <Lede
        label={mins != null ? `Drive time · ${fmtKm(km)} km away` : 'Drive time'}
        value={mins != null ? `${mins}` : '—'}
        unit="min"
      />
      <Words variant="note">
        {mins != null
          ? `Straight-line distance at ${ACCRA_KMH} km/h, which is what Accra traffic averages. SPERO does not give turn-by-turn — open your phone's maps for that.`
          : !positioned
            ? 'This site has no position on record yet, so SPERO cannot work out a distance. It will not guess one.'
            : denied
              ? 'SPERO does not know where this phone is, so there is no distance to work out. Turn location on for SPERO and this fills in.'
              : 'Finding where this phone is…'}
      </Words>

      {site?.lat != null && site?.lon != null ? (
        <View style={styles.gap}>
          <Plot
            height={330}
            at={{ lat: site.lat, lon: site.lon }}
            zoom={13}
            pins={[
              { id: site.site_id, lat: site.lat, lon: site.lon, reading: `${free}`, free: free > 0 },
              ...(at ? [{ id: 'me', lat: at.lat, lon: at.lon }] : []),
            ]}
          />
        </View>
      ) : null}

      <GroupHead title="On arrival" />
      <Group>
        <Fact label={site?.name ?? 'Site'} value={`${free} of ${bays.length} free`} />
        <Fact label="Last checked" value={hhmm(new Date())} />
        {site?.open_24h ? (
          <Fact label="Opening" value="Open 24 hours" />
        ) : (
          <Fact
            label="Opening"
            value={`${(site?.opens ?? '').slice(0, 5)} – ${(site?.closes ?? '').slice(0, 5)}`}
          />
        )}
        {tariff ? (
          <Fact label="Tariff" value={ghs(tariff.energy_per_kwh)} unit="GHS / kWh" tone="money" />
        ) : null}
      </Group>

      <View style={styles.gap}>
        <Tip kind="warn" icon="alert">
          {`Bay counts are from ${hhmm(new Date())}. If the signal drops on the way, this is the last thing we knew — a bay can be taken before you arrive.`}
        </Tip>
      </View>

      <View style={styles.gap}>
        <SplitAct
          left="Station"
          right="Back to map"
          onLeft={() =>
            code ? router.push({ pathname: '/site/[code]', params: { code } }) : undefined
          }
          onRight={() => router.push('/map')}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { marginTop: space['5'] },
});
