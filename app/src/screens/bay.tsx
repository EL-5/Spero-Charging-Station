import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { BayFlag } from '@/components/bay-flag';
import { Group, GroupHead, Lede, Steps, Tip } from '@/components/bits';
import { Board, Cell, Fact } from '@/components/board';
import { Button } from '@/components/button';
import { Dock, NavBar } from '@/components/chrome';
import { Icon } from '@/components/icon';
import { Screen } from '@/components/screen';
import { Label, Words } from '@/components/type';
import { useBay, useBays } from '@/hooks/use-bays';
import { useHistory } from '@/hooks/use-history';
import { useTariff } from '@/hooks/use-tariff';
import { useTokens } from '@/hooks/use-theme';
import { fitsTheEstate, useGarage } from '@/hooks/use-vehicles';
import { ghs, kwh as fmtKwh } from '@/lib/money';
import { space } from '@/theme';

function clock(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('en-GH', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

/**
 * 07 · CHARGER DETAILS — one bay.
 *
 * It answers one question: is this bay the right one for my car, and will it
 * work. Identity off the sticker, the fit check against the driver's own
 * connector, what the last charge here actually cost, and four numbered steps.
 *
 * The enormous figure is the BAY'S rating, and the sentence under it says so,
 * because a driver must never read it as what their car will take.
 */
export function Bay({ bayId }: { bayId: string }) {
  const t = useTokens();
  const { bay, loading, error } = useBay(bayId);
  const { bays } = useBays(bay?.site_code ?? undefined);
  const { vehicles } = useGarage();
  const { tariff } = useTariff();
  const { sessions, totals, sites } = useHistory();

  const car = vehicles.find((v) => v.is_default) ?? vehicles[0];
  const fits = car ? car.standard === bay?.standard : true;
  const free = bay?.public_state === 'free';
  const down = bay?.public_state === 'offline' || bay?.public_state === 'faulted';
  const busy = bay?.public_state === 'in_use';

  // The actuator is earned only by a bay this driver can actually start on,
  // and NOT while the bay row is still loading: declaring the act and painting
  // it have to be decided by the same expression, or the guard fires — which
  // is exactly what it did the first time these two disagreed.
  const act = Boolean(bay) && free && fits;

  // An alternative this driver's car can actually use.
  const alt = bays.find(
    (b) => b.bay_id !== bayId && b.public_state === 'free' && (!car || b.standard === car.standard),
  );

  // "Your last charge here" must be a charge that has ENDED. Quoting the one
  // running now as money paid would make two screens disagree.
  const last = sessions.find(
    (s) => s.state === 'closed' && totals[s.id] != null && sites[s.site_id] === bay?.site_name,
  );

  return (
    <Screen
      act={act}
      head={<NavBar title={bay ? `Bay ${bay.bay_no}` : 'Bay'} onBack={() => router.back()} />}
      dock={
        <Dock>
          {down ? (
            <Button label="Find another bay" tone="line" onPress={() => router.back()} />
          ) : !fits ? (
            <Button
              label={alt ? `See Bay ${alt.bay_no}` : 'Find another bay'}
              tone="line"
              onPress={() =>
                alt
                  ? router.replace({ pathname: '/bay/[id]', params: { id: alt.bay_id } })
                  : router.back()
              }
            />
          ) : busy ? (
            <Button label="Find another bay" tone="line" onPress={() => router.back()} />
          ) : act ? (
            <Button
              label="Scan &amp; start"
              tone="act"
              icon="qr"
              onPress={() => router.push({ pathname: '/scan', params: { bay: bayId } })}
            />
          ) : (
            <Button label={loading ? 'Reading the bay…' : 'Not available'} tone="line" disabled />
          )}
        </Dock>
      }
    >
      {/* The sticker: what is physically printed on the front of the unit. */}
      <View style={[styles.sticker, { borderColor: t['rule-2'], backgroundColor: t['paper-hi'] }]}>
        <Icon name="plug" size={22} color={t.ink} />
        <View style={styles.stickerBody}>
          <Label variant="lab">{bay?.site_name ?? '—'}</Label>
          <Label variant="lab_lg">{bay?.bay_id ?? '—'}</Label>
          <Words variant="h3">{bay?.standard ?? '—'}</Words>
        </View>
        <BayFlag state={bay?.public_state ?? null} />
      </View>

      <Lede
        label="This bay delivers up to"
        value={bay?.rated_kw ? bay.rated_kw.toFixed(0) : '—'}
        unit="kW"
      />
      <Words variant="note">
        That is the bay&apos;s ceiling, not what you will draw. Your car asks for what it can take,
        and the figure on the session screen is the car&apos;s, not the bay&apos;s.
      </Words>

      <View style={styles.gap}>
        {down ? (
          <Tip kind="bad" icon="alert">
            {`This bay is not answering. Operations has been told.${alt ? ` Bay ${alt.bay_no} is free and takes your car.` : ''}`}
          </Tip>
        ) : !fits && car ? (
          <Tip kind="warn" icon="alert">
            {`This bay is ${bay?.standard}. Your ${car.make} ${car.model} takes ${car.standard} — pick another bay.${
              !fitsTheEstate(car.standard)
                ? ' No SPERO bay takes that socket, so this network cannot charge it at all.'
                : ''
            }`}
          </Tip>
        ) : busy ? (
          <Tip kind="warn" icon="clock">
            {`Someone is charging here.${alt ? ` Bay ${alt.bay_no} is free now and takes your car.` : ''}`}
          </Tip>
        ) : (
          <Tip icon="check">
            {car
              ? `${bay?.standard ?? '—'} fits your ${car.make} ${car.model}.${bay?.standard === 'CCS2' ? ' It is the socket with two round pins under a flat top.' : ''}`
              : `This bay is ${bay?.standard ?? '—'}. Add your car in the garage and SPERO will check the fit for you.`}
          </Tip>
        )}
      </View>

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

      {last ? (
        <>
          <GroupHead
            title="What it will cost you"
            right={
              <Label variant="lab">
                {new Date(last.started_at).toLocaleDateString('en-GH', {
                  day: 'numeric',
                  month: 'short',
                })}
              </Label>
            }
          />
          <Board top>
            <Cell label="Delivered" value={fmtKwh((last.energy_wh ?? 0) / 1000, 1)} unit="kWh" />
            <Cell
              label="Plugged in"
              value={
                last.ended_at
                  ? `${Math.max(0, Math.round((new Date(last.ended_at).getTime() - new Date(last.started_at).getTime()) / 60000))}`
                  : '—'
              }
              unit="min"
            />
            <Cell label="GHS paid" value={ghs(totals[last.id])} tone="money" />
          </Board>
          <Words variant="note" style={styles.under}>
            {`Your last charge at this station — ${clock(last.started_at)} to ${clock(last.ended_at)}.`}
          </Words>
        </>
      ) : null}

      {down ? null : (
        <>
          <GroupHead title="How to start" />
          <Steps
            items={[
              { title: 'Park so the socket reaches' },
              { title: 'Plug the cable into your car', sub: 'until it clicks' },
              { title: 'Scan the code on the front of this unit', sub: 'above the holster' },
              { title: 'Power starts in about 10 seconds' },
            ]}
          />
        </>
      )}

      {tariff ? (
        <View style={styles.gap}>
          <Tip icon="clock">
            {`The idle fee starts ${tariff.idle_grace_min} minutes after your car stops drawing power. GHS ${ghs(tariff.idle_per_min)} per minute after that.`}
          </Tip>
        </View>
      ) : null}

      {error ? (
        <View style={styles.gap}>
          <Tip kind="bad" icon="alert">
            {error}
          </Tip>
        </View>
      ) : null}

      <View style={styles.gap}>
        <Button label="Report a problem" tone="quiet" icon="alert" />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  sticker: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    padding: space['4'],
    borderWidth: StyleSheet.hairlineWidth * 2,
    marginBottom: space['4'],
  },
  stickerBody: { flex: 1, gap: space['2'] },
  gap: { marginTop: space['5'] },
  under: { marginTop: space['2'] },
});
