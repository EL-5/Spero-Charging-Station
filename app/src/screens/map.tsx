import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Board, Cell, Fact } from '@/components/board';
import { Chip, ChipRow, Flag, Tip } from '@/components/bits';
import { Button, ButtonRow } from '@/components/button';
import { TabBar } from '@/components/chrome';
import { Icon } from '@/components/icon';
import { ListRow } from '@/components/bits';
import { Screen } from '@/components/screen';
import { Label, Words } from '@/components/type';
import { Plot } from '@/components/plot';
import { useSites, type SiteRow } from '@/hooks/use-sites';
import { useTariff } from '@/hooks/use-tariff';
import { useTokens } from '@/hooks/use-theme';
import { ghs } from '@/lib/money';
import { useWhere } from '@/hooks/use-where';
import { fmtKm, wayTo } from '@/lib/distance';
import { TAP, radius, space } from '@/theme';

/**
 * 05 · FIND A CHARGER.
 *
 * The prototype draws a surveyed plot with the emblem standing on each station.
 * A real map needs a tile provider and a key, which is a commercial decision
 * nobody has made, so this is the list the plot was always a view onto — the
 * same stations, the same three readings, the same sheet — and the plot lands
 * when the provider does. It is not a placeholder for the data; the data is
 * real. It is a placeholder for the picture.
 *
 * The three filters each exclude something real. A filter that never removes a
 * station is a lie.
 */
type FilterKey = 'free' | 'fast' | 'open24';

export function Map() {
  const t = useTokens();
  const { sites, loading, error, reload } = useSites();
  const { at } = useWhere();
  const { tariff } = useTariff();
  const [on, setOn] = useState<FilterKey[]>(['free']);
  const [selected, setSelected] = useState<string | null>(null);

  const FILTERS: { key: FilterKey; label: string; keep: (s: SiteRow) => boolean }[] = [
    { key: 'free', label: 'Free now', keep: (s) => (s.free ?? 0) > 0 },
    { key: 'fast', label: '180 kW+', keep: (s) => (s.power_ceiling_kw ?? 0) >= 180 },
    { key: 'open24', label: '24 hours', keep: (s) => Boolean(s.open_24h) },
  ];

  const shown = useMemo(
    () => sites.filter((s) => FILTERS.every((f) => !on.includes(f.key) || f.keep(s))),
    [sites, on],
  );

  const free = shown.reduce((n, s) => n + (s.free ?? 0), 0);
  const chosen = shown.find((s) => s.site_id === selected) ?? shown[0] ?? null;

  function toggle(k: FilterKey) {
    setOn((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : prev.concat(k)));
  }

  return (
    <Screen
      tabs={<TabBar />}
      dock={
        chosen ? (
          <View style={[styles.sheet, { backgroundColor: t['paper-over'], borderTopColor: t.ink }]}>
            <View style={styles.sheetHead}>
              <View style={styles.grow}>
                <Words variant="h3" numberOfLines={1}>
                  {chosen.name ?? '—'}
                </Words>
                <Label variant="lab" style={styles.sheetSub}>
                  {chosen.area ?? '—'}
                </Label>
              </View>
              <Label variant="lab">
                {chosen.open_24h
                  ? 'Open 24 hours'
                  : `${(chosen.opens ?? '').slice(0, 5)} – ${(chosen.closes ?? '').slice(0, 5)}`}
              </Label>
            </View>

            <Board>
              <Cell
                label="Bays free"
                lead
                value={`${chosen.free ?? 0}`}
                unit={`/${chosen.total ?? 0}`}
                tone={(chosen.free ?? 0) > 0 ? 'ready' : 'off'}
              />
              <Cell label="Fastest bay" value={`${chosen.power_ceiling_kw ?? '—'}`} unit="kW" />
              <Cell label="Drawing now" value={(chosen.kw_now ?? 0).toFixed(0)} unit="kW" />
            </Board>

            {tariff ? (
              <Fact label="Tariff" value={ghs(tariff.energy_per_kwh)} unit="GHS / kWh" tone="money" />
            ) : null}

            <ButtonRow>
              <View style={styles.half}>
                <Button
                  label="Details"
                  tone="line"
                  onPress={() =>
                    chosen.code
                      ? router.push({ pathname: '/site/[code]', params: { code: chosen.code } })
                      : undefined
                  }
                />
              </View>
              <View style={styles.half}>
                <Button
                  label="Navigate"
                  tone="ink"
                  icon="nav"
                  onPress={() =>
                    chosen.code
                      ? router.push({ pathname: '/navigate', params: { code: chosen.code } })
                      : undefined
                  }
                />
              </View>
            </ButtonRow>
          </View>
        ) : undefined
      }
      refreshControl={undefined}
    >
      <View style={[styles.search, { backgroundColor: t['paper-hi'], borderBottomColor: t['rule-2'] }]}>
        <Icon name="search" size={19} color={t['ink-3']} />
        <Words variant="body" tone="ink-3" style={styles.grow}>
          Where to charge?
        </Words>
        <Flag kind={free > 0 ? 'ok' : 'off'}>{`${free} free`}</Flag>
      </View>

      <View style={styles.chips}>
        <ChipRow>
          {FILTERS.map((f) => (
            <Chip key={f.key} label={f.label} on={on.includes(f.key)} onPress={() => toggle(f.key)} />
          ))}
        </ChipRow>
      </View>

      {error ? (
        <View style={styles.gap}>
          <Tip kind="bad" icon="alert">
            {error}
          </Tip>
        </View>
      ) : null}

      <View style={styles.list}>
        {shown.map((s) => (
          <ListRow
            key={s.site_id}
            icon="pin"
            title={s.name ?? '—'}
            /* km · min · kW once the phone knows where it is; the area
               instead while it does not, because three facts and a place name
               will not fit on one line at 372px. */
            sub={
              wayTo(at, s).km != null
                ? [
                    `${fmtKm(wayTo(at, s).km)} km`,
                    `${wayTo(at, s).mins} min`,
                    s.power_ceiling_kw ? `${s.power_ceiling_kw} kW` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : [s.code, s.area].filter(Boolean).join(' · ')
            }
            onPress={() => setSelected(s.site_id)}
            accessibilityLabel={`${s.name}, ${s.free ?? 0} of ${s.total ?? 0} free`}
            right={
              <Flag kind={(s.free ?? 0) > 0 ? 'ok' : (s.total ?? 0) === 0 ? 'off' : 'warn'}>
                {(s.free ?? 0) > 0 ? `${s.free} free` : 'All busy'}
              </Flag>
            }
          />
        ))}
        {!loading && shown.length === 0 ? (
          <View style={styles.gap}>
            <Tip icon="info">
              Nothing matches those filters. Every one of them removes something real, so clearing one
              will bring stations back.
            </Tip>
          </View>
        ) : null}
      </View>

      <View style={styles.gap}>
        <Plot
          height={330}
          at={at}
          pins={shown
            .filter((s) => s.lat != null && s.lon != null)
            .map((s) => ({
              id: s.site_id,
              lat: s.lat as number,
              lon: s.lon as number,
              reading: `${s.free ?? 0}`,
              free: (s.free ?? 0) > 0,
              onPress: () => setSelected(s.site_id),
            }))}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  half: { flex: 1 },
  search: {
    minHeight: TAP + space['2'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    paddingHorizontal: space['4'],
    borderBottomWidth: 2,
  },
  chips: { marginTop: space['4'] },
  list: { marginTop: space['6'] },
  gap: { marginTop: space['5'] },
  sheet: {
    borderTopWidth: 2,
    paddingTop: space['4'],
    paddingHorizontal: space.gutter,
    paddingBottom: space['4'],
    gap: space['3'],
  },
  sheetHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space['4'] },
  sheetSub: { marginTop: space['2'] },
});
