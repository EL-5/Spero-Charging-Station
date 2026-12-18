import { Tip } from '@/components/bits';

export type { Pin } from '@/components/plot';

/**
 * THE PLOT, ON WEB — which is to say, not.
 *
 * `@maplibre/maplibre-react-native` wraps the native MapLibre SDKs and has no
 * web implementation, and the web build here exists for one reason: it is the
 * preview that gets looked at on a laptop while the app is being built. A
 * renderer that throws at import would cost that preview to gain nothing, so
 * the web variant says what is missing instead.
 *
 * Metro picks this file for web and `plot.tsx` for iOS and Android. The props
 * are identical on purpose — a platform variant that drifts from its sibling
 * is worse than not having one.
 */
export function Plot(_: {
  height?: number;
  pins?: unknown[];
  at?: { lat: number; lon: number } | null;
  zoom?: number;
}) {
  return (
    <Tip icon="map">
      The surveyed plot draws on a phone. This is the web preview, which has no native map
      renderer — the stations, counts and distances below are the real ones on either.
    </Tip>
  );
}
