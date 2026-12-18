import { NativeModules, StyleSheet, TurboModuleRegistry, View } from 'react-native';

import { Tip } from '@/components/bits';
import { Label } from '@/components/type';
import { useScheme, useTokens } from '@/hooks/use-theme';
import { ACCRA, TILE_CREDIT, plotStyle } from '@/lib/plot-style';

/* THE RENDERER IS LOADED AT RUN TIME, NOT AT IMPORT.
   MapLibre wraps a native SDK, so it exists in a development build and in a
   store build and does not exist in Expo Go. A top-level import would take
   the whole app down in Expo Go the moment anything reached this file —
   which would cost the phone preview that this product has been checked on
   all the way through. Loaded this way, Expo Go keeps working everywhere and
   this one component says the plot is a build thing. */
type MapLibre = {
  Camera: React.ComponentType<Record<string, unknown>>;
  Map: React.ComponentType<Record<string, unknown>>;
  Marker: React.ComponentType<Record<string, unknown>>;
};

let renderer: MapLibre | null | undefined;

/**
 * Is the NATIVE side of MapLibre in this binary?
 *
 * Asking this first, before requiring the package, is the whole trick. The
 * package's own entry point reaches TurboModuleRegistry.getEnforcing() while
 * it is still being evaluated — `getEnforcing` is named for what it does, and
 * it throws. Wrapping the require in try/catch is not enough in practice:
 * Metro caches a module that threw and rethrows on every later require, and in
 * a release build the throw can escape before our catch is installed. So we
 * ask the non-enforcing form, which answers null instead of throwing, and
 * never touch the package unless the answer is yes.
 *
 * This is also what makes a STALE DEVELOPMENT BUILD survive. A build made
 * before the MapLibre config plugin was added has the JavaScript and not the
 * native module, and looks exactly like Expo Go from in here: the import
 * resolves, the component mounts, and MLRNCameraModule is not registered.
 */
function nativeIsPresent(): boolean {
  try {
    if (TurboModuleRegistry?.get?.('MLRNCameraModule')) return true;
  } catch {
    /* older runtimes throw rather than answer; fall through */
  }
  try {
    const nm = NativeModules as Record<string, unknown>;
    return Boolean(nm.MLRNCameraModule ?? nm.MLRNModule ?? nm.MLNModule);
  } catch {
    return false;
  }
}

function maplibre(): MapLibre | null {
  if (renderer !== undefined) return renderer;
  if (!nativeIsPresent()) {
    renderer = null;
    return renderer;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const m = require('@maplibre/maplibre-react-native');
    renderer = m?.Map ? (m as MapLibre) : null;
  } catch {
    renderer = null;
  }
  return renderer;
}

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
  const ml = maplibre();

  if (!ml) {
    return (
      <Tip icon="map">
        The surveyed plot needs the native map renderer. It is in a development build made since
        the map was added, and not in Expo Go. Everything else on this screen is the same in
        both.
      </Tip>
    );
  }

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
      <ml.Map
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
        <ml.Camera center={[centre.lon, centre.lat]} zoom={zoom} />
        {pins.map((p) => (
          <ml.Marker key={p.id} id={p.id} lngLat={[p.lon, p.lat]} anchor="center" onPress={p.onPress}>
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
          </ml.Marker>
        ))}
      </ml.Map>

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
