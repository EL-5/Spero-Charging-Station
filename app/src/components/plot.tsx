import { Camera, Map, Marker } from '@maplibre/maplibre-react-native';
import { StyleSheet, View } from 'react-native';

import { Tip } from '@/components/bits';
import { Label } from '@/components/type';
import { useScheme, useTokens } from '@/hooks/use-theme';
import { ACCRA, TILE_CREDIT, plotStyle } from '@/lib/plot-style';

export type Pin = {
  id: string;
  lat: number;
  lon: number;
  /** The free-bay count drawn beside the mark, as the prototype's survey pane
   *  draws it. Null draws the mark alone. */
  reading?: string | null;
  free?: boolean;
  onPress?: () => void;
};

/**
 * THE SURVEYED PLOT.
 *
 * Drawn, not photographed, and drawn in the same hand as the rest of the
 * product — see plot-style.ts for why each layer is the weight it is.
 *
 * It renders nothing until a tile endpoint is configured, and says so plainly
 * rather than showing an empty grey rectangle. A map that cannot load is worse
 * than a sentence explaining that it is not here yet, because the driver spends
 * ten seconds deciding which it is.
 */
export function Plot({
  height = 330,
  pins = [],
  at,
  zoom = 12,
}: {
  height?: number;
  pins?: Pin[];
  /** Where to centre. Defaults to the middle of the estate. */
  at?: { lat: number; lon: number } | null;
  zoom?: number;
}) {
  const t = useTokens();
  const scheme = useScheme();
  const style = plotStyle(scheme);

  if (!style) {
    return (
      <Tip icon="map">
        The surveyed plot goes here. It needs a tile endpoint — see docs/MAP.md — and renders the
        moment EXPO_PUBLIC_TILES_URL is set. The stations, counts and distances are the real ones
        either way.
      </Tip>
    );
  }

  const centre = at ?? ACCRA;

  return (
    <View style={[styles.frame, { height, borderColor: t['rule-2'], backgroundColor: t['paper-lo'] }]}>
      <Map
        style={styles.fill}
        mapStyle={style as never}
        /* The renderer's own furniture is off: this product draws its own
           credit in its own type, and a compass, a logo badge and a tilt
           gesture are three things Direction D does not have. */
        attribution={false}
        logo={false}
        compass={false}
        touchRotate={false}
        touchPitch={false}
      >
        <Camera center={[centre.lon, centre.lat]} zoom={zoom} />
        {pins.map((p) => (
          <Marker key={p.id} id={p.id} lngLat={[p.lon, p.lat]} anchor="center" onPress={p.onPress}>
            <View style={styles.pin} pointerEvents="none">
              {/* the map's own instrument, as the onboarding survey draws it:
                  a crosshair in ink, never the emblem — the mark is not
                  redrawn at 14px and would be illegible on night stock */}
              <View style={[styles.ring, { borderColor: t.ink }]} />
              <View style={[styles.dot, { backgroundColor: t.ink }]} />
              {p.reading ? (
                <Label
                  variant="lab_i"
                  style={[styles.reading, { color: p.free ? t.ready : t.ink }]}
                >
                  {p.reading}
                </Label>
              ) : null}
            </View>
          </Marker>
        ))}
      </Map>

      {/* OpenStreetMap's credit, set in the product's own type rather than in
          a renderer badge */}
      <View style={styles.credit} pointerEvents="none">
        <Label variant="lab_sm">{TILE_CREDIT}</Label>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderWidth: 1.5, overflow: 'hidden' },
  fill: { flex: 1 },
  pin: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ring: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5 },
  dot: { width: 4, height: 4, borderRadius: 2, marginLeft: -9 },
  reading: { marginLeft: 4 },
  credit: { position: 'absolute', left: 8, bottom: 6 },
});
