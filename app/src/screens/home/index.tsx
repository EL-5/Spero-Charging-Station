import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Board, Cell } from '@/components/board';
import { Avatar, Flag, Group, GroupHead, ListRow, Tip, initialsOf } from '@/components/bits';
import { Button, ButtonRow } from '@/components/button';
import { AppBar, IconButton, TabBar } from '@/components/chrome';
import { LiveField } from '@/components/live-field';
import { Screen } from '@/components/screen';
import { Figure, Label } from '@/components/type';
import { useCharge } from '@/hooks/use-charge';
import { useDriver } from '@/hooks/use-driver';
import { useNotices } from '@/hooks/use-notices';
import { useHistory } from '@/hooks/use-history';
import { useWhere } from '@/hooks/use-where';
import { fmtKm, wayTo } from '@/lib/distance';
import { useSites } from '@/hooks/use-sites';
import { ghs, kwh as fmtKwh } from '@/lib/money';
import { space } from '@/theme';

/**
 * 04 · HOME.
 *
 * When a session is running the live reading IS the screen: a green field with
 * navy lettered on it, one object made of the lamp, the label, the enormous
 * figure and the scale. Nothing else on the screen is green, and the actions
 * are the ink slab, so orange is left free to do the money.
 *
 * With nothing running the same furniture holds: the board of readings, the
 * nearby group, the wallet foot. The screen does not change shape, only what
 * it is reporting.
 */
export function Home() {
  const { driver, wallet } = useDriver();
  const { sites, loading, error } = useSites();
  const { charge, open, kwh, soc, stale, estimate, kw, minutesTo } = useCharge();
  const { months } = useHistory();
  const { unread } = useNotices();

  const month = months[0];
  const freeNow = sites.reduce((n, s) => n + (s.free ?? 0), 0);

  /* NEAREST MEANS NEAREST. While the phone's position is unknown the list
     keeps the order the database gave it rather than claiming a ranking it
     cannot justify. */
  const { at } = useWhere();
  const nearest = [...sites]
    .map((s) => ({ s, ...wayTo(at, s) }))
    .sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity))
    .slice(0, 3);

  return (
    <Screen
      head={
        <AppBar
          right={
            <>
              <IconButton
                name="bell"
                label="Notifications"
                badge={unread || undefined}
                onPress={() => router.push('/notifications')}
              />
              <Avatar
                initials={initialsOf(driver?.first_name, driver?.last_name)}
                onPress={() => router.push('/settings')}
                label="Profile and settings"
              />
            </>
          }
        />
      }
      tabs={<TabBar live={open} />}
      bleed
    >
      {open && charge ? (
        <>
          <LiveField
            pct={soc}
            setpoint={driver?.charge_limit_pct ?? null}
            toGo={(() => {
              if (stale) return '—';
              const m = minutesTo(driver?.charge_limit_pct ?? null);
              return m == null ? '—' : String(m);
            })()}
            unit="min"
            eta={stale ? 'no reading' : `to ${driver?.charge_limit_pct ?? 80}%`}
            bay={charge.reference}
          />
          <Board>
            <Cell
              label="Drawing now"
              value={kw != null ? kw.toFixed(1) : '—'}
              unit="kW"
              tone={stale ? 'ink-3' : undefined}
            />
            <Cell label="Delivered" value={fmtKwh(kwh, 1)} unit="kWh" />
            <Cell label="GHS so far" value={ghs(estimate)} tone="money" />
          </Board>
        </>
      ) : null}

      <View style={styles.pad}>
        {open ? (
          <>
            <Button label="Open the session" tone="ink" icon="bolt" iconFilled onPress={() => router.push('/charging')} />
            <ButtonRow>
              <View style={styles.half}>
                <Button label="Scan a bay" tone="line" icon="qr" onPress={() => router.push('/scan')} />
              </View>
              <View style={styles.half}>
                <Button label="Find a charger" tone="line" onPress={() => router.push('/map')} />
              </View>
            </ButtonRow>
          </>
        ) : (
          <>
            <Button label="Scan a bay" tone="ink" icon="qr" onPress={() => router.push('/scan')} />
            <View style={styles.gap}>
              <Button label="Find a charger" tone="line" icon="pin" onPress={() => router.push('/map')} />
            </View>
          </>
        )}

        <GroupHead
          title={open ? 'Nearby' : `${freeNow} bays free now`}
          right={<Button label="All stations" tone="quiet" onPress={() => router.push('/map')} />}
        />
        <Group>
          {nearest.map(({ s, km, mins }) => (
            <ListRow
              key={s.site_id}
              icon="pin"
              title={s.name ?? '—'}
              sub={[
                km != null ? `${fmtKm(km)} km` : s.area,
                mins != null ? `${mins} min` : null,
                s.power_ceiling_kw ? `${s.power_ceiling_kw} kW` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              accessibilityLabel={`${s.name}, ${s.free ?? 0} of ${s.total ?? 0} bays free`}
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
                  <Label variant="lab_sm">{(s.free ?? 0) > 0 ? 'free' : 'all busy'}</Label>
                </>
              }
            />
          ))}
        </Group>
        {loading ? <Label variant="lab_sm">Reading the estate…</Label> : null}
        {error ? <View style={styles.gap}><Tip kind="bad" icon="alert">{error}</Tip></View> : null}
      </View>

      {/* The standing figures sit at the FOOT of the screen, not wherever the
          station list happens to end. On a phone with three stations that left
          a third of the display empty beneath them, which read as a page that
          had failed to finish loading. */}
      <View style={styles.foot}>
        <Board top>
          <Cell label="GHS in wallet" value={ghs(wallet?.balance)} tone="money" />
          <Cell label="Charged this month" value={fmtKwh(month?.kwh, 1)} unit="kWh" />
        </Board>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: space.gutter, paddingTop: space['4'], gap: space['3'] },
  foot: { marginTop: 'auto', paddingTop: space['6'] },
  half: { flex: 1 },
  gap: { marginTop: space['3'] },
});
