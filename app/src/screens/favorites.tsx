import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Flag, Group, GroupHead, ListRow, Tip } from '@/components/bits';
import { Button } from '@/components/button';
import { NavBar } from '@/components/chrome';
import { Screen } from '@/components/screen';
import { Figure, Label, Words } from '@/components/type';
import { useFavourites } from '@/hooks/use-notices';
import { useSites } from '@/hooks/use-sites';
import { space } from '@/theme';

/**
 * 14 · SAVED STATIONS.
 *
 * The same row as everywhere else, carrying the same three readings in the same
 * places — a saved station is not a different kind of station.
 */
export function Favorites() {
  const { sites, loading } = useSites();
  const { siteIds, toggle } = useFavourites();

  const saved = sites.filter((s) => siteIds.includes(s.site_id));
  const rest = sites.filter((s) => !siteIds.includes(s.site_id));

  return (
    <Screen head={<NavBar title="Saved stations" onBack={() => router.back()} />}>
      {saved.length === 0 && !loading ? (
        <View style={styles.gap}>
          <Tip icon="heart">
            Nothing saved yet. Save a station and it sits at the top of this list, with the same free
            count as everywhere else.
          </Tip>
        </View>
      ) : null}

      {saved.length > 0 ? (
        <>
          <GroupHead title="Saved" right={<Label variant="lab">{`${saved.length}`}</Label>} />
          <Group>
            {saved.map((s) => (
              <ListRow
                key={s.site_id}
                icon="pin"
                title={s.name ?? '—'}
                sub={[s.code, s.area].filter(Boolean).join(' · ')}
                onPress={() =>
                  s.code ? router.push({ pathname: '/site/[code]', params: { code: s.code } }) : undefined
                }
                right={
                  <>
                    <Figure
                      size="row"
                      value={`${s.free ?? 0}`}
                      unit={`/${s.total ?? 0}`}
                      tone={(s.free ?? 0) > 0 ? 'ready' : 'off'}
                    />
                    <Button label="Remove" tone="quiet" onPress={() => void toggle(s.site_id)} />
                  </>
                }
              />
            ))}
          </Group>
        </>
      ) : null}

      <GroupHead title="Everywhere else" />
      <Group>
        {rest.map((s) => (
          <ListRow
            key={s.site_id}
            icon="pin"
            title={s.name ?? '—'}
            sub={[s.code, s.area].filter(Boolean).join(' · ')}
            onPress={() => void toggle(s.site_id)}
            accessibilityLabel={`Save ${s.name}`}
            right={<Flag kind={(s.free ?? 0) > 0 ? 'ok' : 'off'}>{`${s.free ?? 0} free`}</Flag>}
          />
        ))}
      </Group>
      {rest.length > 0 ? (
        <Words variant="note" style={styles.gap}>
          Tap a station to save it.
        </Words>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { marginTop: space['5'] },
});
