import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Group, GroupHead, ListRow, Tip } from '@/components/bits';
import { Button } from '@/components/button';
import { IconButton, NavBar, TabBar } from '@/components/chrome';
import { Screen } from '@/components/screen';
import { Figure, Label, Words } from '@/components/type';
import { useFavourites } from '@/hooks/use-notices';
import { useSites } from '@/hooks/use-sites';
import { useWhere } from '@/hooks/use-where';
import { fmtKm, wayTo } from '@/lib/distance';
import { space } from '@/theme';

function now(): string {
  return new Date().toLocaleTimeString('en-GH', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

/**
 * 14 · SAVED STATIONS — take me back to the place I use.
 *
 * Two lists in the order the driver chose, never re-sorted by distance: a
 * shortlist is a memory, and a list that reshuffles is a list you cannot
 * learn.
 *
 * Every row carries its count in the same figure column home's nearby rows
 * use, and a saved row gets a separate 44px target that goes straight to
 * navigation. Nothing here is live energy, so there is no orange on this
 * screen at all; the count is stamped with the time it was true instead.
 */
export function Favorites() {
  const { sites, loading } = useSites();
  const { siteIds, toggle } = useFavourites();
  const { at } = useWhere();

  const saved = sites.filter((s) => siteIds.includes(s.site_id));
  const rest = sites.filter((s) => !siteIds.includes(s.site_id));

  function hours(s: (typeof sites)[number]): string {
    return s.open_24h
      ? '24 h'
      : `${(s.opens ?? '').slice(0, 5)}–${(s.closes ?? '').slice(0, 5)}`;
  }

  function reading(s: (typeof sites)[number]) {
    const free = s.free ?? 0;
    const total = s.total ?? 0;
    return (
      <>
        <Figure size="row" value={`${free}`} unit={`/${total}`} tone={free > 0 ? 'ready' : 'off'} />
        <Label variant="lab_sm">{free > 0 ? 'free' : 'all busy'}</Label>
      </>
    );
  }

  return (
    <Screen
      head={
        <NavBar
          title="Saved stations"
          onBack={() => router.back()}
          right={
            <IconButton
              name="map"
              label="Show saved stations on the map"
              onPress={() => router.push('/map')}
            />
          }
        />
      }
      tabs={<TabBar />}
    >
      {saved.length === 0 && !loading ? (
        <View style={styles.empty}>
          <Words variant="h2">No saved stations yet</Words>
          <Words variant="body" style={styles.centre}>
            Tap the heart on any station and it will appear here for one-tap navigation.
          </Words>
          <View style={styles.emptyAction}>
            <Button label="Browse the map" tone="line" onPress={() => router.push('/map')} />
          </View>
        </View>
      ) : (
        <>
          <GroupHead title="Saved" right={<Label variant="lab">As you saved them</Label>} />
          <Group>
            {saved.map((s) => (
              <ListRow
                key={s.site_id}
                title={s.name ?? '—'}
                sub={[
                  wayTo(at, s).km != null ? `${fmtKm(wayTo(at, s).km)} km` : null,
                  `${s.power_ceiling_kw ?? '—'} kW`,
                  wayTo(at, s).km != null ? null : hours(s),
                ]
                  .filter(Boolean)
                  .join(' · ')}
                onPress={() =>
                  s.code ? router.push({ pathname: '/site/[code]', params: { code: s.code } }) : undefined
                }
                right={
                  <View style={styles.rowRight}>
                    <View style={styles.reading}>{reading(s)}</View>
                    <IconButton
                      name="nav"
                      label={`Navigate to ${s.name}`}
                      onPress={() =>
                        s.code
                          ? router.push({ pathname: '/navigate', params: { code: s.code } })
                          : undefined
                      }
                    />
                  </View>
                }
              />
            ))}
          </Group>

          <View style={styles.gap}>
            <Tip icon="clock">
              {`Bay counts were last checked at ${now()}. A bay can be taken before you arrive.`}
            </Tip>
          </View>
        </>
      )}

      <GroupHead title="Nearby, not saved" />
      <Group>
        {rest.map((s) => (
          <ListRow
            key={s.site_id}
            title={s.name ?? '—'}
            sub={[
                  wayTo(at, s).km != null ? `${fmtKm(wayTo(at, s).km)} km` : null,
                  `${s.power_ceiling_kw ?? '—'} kW`,
                  wayTo(at, s).km != null ? null : hours(s),
                ]
                  .filter(Boolean)
                  .join(' · ')}
            onPress={() =>
              s.code ? router.push({ pathname: '/site/[code]', params: { code: s.code } }) : undefined
            }
            right={
              <View style={styles.rowRight}>
                <View style={styles.reading}>{reading(s)}</View>
                <IconButton
                  name="heart"
                  label={`Save ${s.name}`}
                  onPress={() => void toggle(s.site_id)}
                />
              </View>
            }
          />
        ))}
      </Group>
      <Words variant="note" style={styles.under}>
        The heart saves a station here. On the station screen the same thing is the Save action at
        the top right, and tapping it again removes it.
      </Words>
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: space['3'], marginTop: space['10'] },
  emptyAction: { width: '100%', maxWidth: 240, marginTop: space['4'] },
  centre: { textAlign: 'center' },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: space['2'] },
  reading: { alignItems: 'flex-end', gap: space['1'] },
  gap: { marginTop: space['5'] },
  under: { marginTop: space['2'] },
});
