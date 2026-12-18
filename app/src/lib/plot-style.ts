/**
 * THE SURVEYED PLOT, AS A MAPLIBRE STYLE.
 *
 * Direction D's map is not a map product with the colour turned down. It is a
 * survey drawing: paper ground, white blocks with a drawn edge, arterials at
 * rule weight and minor roads thinner, water a shade off the ground, and no
 * points of interest at all — no restaurant pins, no petrol stations, no
 * supermarket logos. A driver looking for a charger is not browsing.
 *
 * Every colour below comes from the theme the rest of the product is drawn
 * with, so the plot turns over to night stock with everything else rather
 * than being a lit rectangle in a dark app.
 *
 * The schema is Protomaps' basemap: `earth`, `water`, `landuse`, `landcover`,
 * `roads`, `buildings`, `boundaries`, `places`, `pois`, `transit`. We draw six
 * of those and deliberately never reference `pois`.
 *
 * https://docs.protomaps.com/basemaps/layers
 */
import { faces, schemes, type Scheme } from '@/theme';

/** Where the tiles come from. A ZXY endpoint, not a PMTiles archive: the
 *  Protomaps serverless function turns a PMTiles file in object storage into
 *  ordinary {z}/{x}/{y}.mvt requests, which every MapLibre renderer reads
 *  natively on both platforms. See docs/MAP.md. */
export const TILES_URL = process.env.EXPO_PUBLIC_TILES_URL ?? null;

/** OpenStreetMap's licence requires the credit. It is drawn by the screen, not
 *  by the renderer, so it sits in the product's own type rather than in a grey
 *  corner badge. */
export const TILE_CREDIT = '© OpenStreetMap';

/** Accra, and how far out the plot ever goes. */
export const ACCRA = { lat: 5.6037, lon: -0.187 };

type Style = Record<string, unknown>;

export function plotStyle(scheme: Scheme, tiles = TILES_URL): Style | null {
  if (!tiles) return null;
  const t = schemes[scheme];

  /* One source. Protomaps serves the whole basemap as a single vector tile
     set, so every layer below is a different filter on the same request. */
  const sources = {
    plot: {
      type: 'vector',
      tiles: [tiles],
      maxzoom: 15,
      attribution: TILE_CREDIT,
    },
  };

  const fill = (id: string, source_layer: string, color: string, filter?: unknown[]) => ({
    id,
    type: 'fill',
    source: 'plot',
    'source-layer': source_layer,
    ...(filter ? { filter } : {}),
    paint: { 'fill-color': color },
  });

  const line = (
    id: string,
    source_layer: string,
    color: string,
    width: unknown,
    filter?: unknown[],
  ) => ({
    id,
    type: 'line',
    source: 'plot',
    'source-layer': source_layer,
    ...(filter ? { filter } : {}),
    layout: { 'line-cap': 'square', 'line-join': 'round' },
    paint: { 'line-color': color, 'line-width': width },
  });

  return {
    version: 8,
    name: `SPERO plot · ${scheme}`,
    glyphs: process.env.EXPO_PUBLIC_GLYPHS_URL ?? undefined,
    sources,
    layers: [
      /* the ground. Not white: the plot is a surface one step down from the
         paper the screen is printed on, exactly like every other plate. */
      { id: 'ground', type: 'background', paint: { 'background-color': t['paper-lo'] } },
      fill('earth', 'earth', t['paper-lo']),

      /* water is the one thing allowed to differ from the ground by tone
         rather than by edge, because a coastline drawn as an outline reads as
         a road */
      fill('water', 'water', t.rule),

      /* parks and the airport apron: a shade between ground and plate, so the
         city reads as having texture without anything being coloured */
      fill('landcover', 'landcover', t['paper-lo']),
      fill('landuse', 'landuse', t.paper),

      /* THE BLOCKS. White plates with a drawn edge — the same construction as
         every group in the product. They appear only when you are close
         enough for a block to mean something. */
      {
        id: 'buildings',
        type: 'fill',
        source: 'plot',
        'source-layer': 'buildings',
        minzoom: 13,
        paint: {
          'fill-color': t['paper-hi'],
          'fill-outline-color': t.rule,
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14, 1],
        },
      },

      /* the minor roads, at rule strength, under everything */
      line('roads-minor', 'roads', t.rule, [
        'interpolate',
        ['linear'],
        ['zoom'],
        11,
        0.6,
        16,
        2,
      ], ['in', ['get', 'kind'], ['literal', ['minor_road', 'path', 'other']]]),

      /* the arterials. Square caps, because this is a drawing */
      line('roads-major', 'roads', t['rule-2'], [
        'interpolate',
        ['linear'],
        ['zoom'],
        10,
        1,
        16,
        4,
      ], ['in', ['get', 'kind'], ['literal', ['medium_road', 'major_road']]]),

      /* the motorway, which in Accra is one road and worth telling apart */
      line('roads-highway', 'roads', t['ink-3'], [
        'interpolate',
        ['linear'],
        ['zoom'],
        9,
        1.4,
        16,
        5,
      ], ['==', ['get', 'kind'], 'highway']),

      /* the country edge, barely there */
      line('boundary', 'boundaries', t['rule-2'], 0.8),

      /* PLACE NAMES ONLY, in the product's own mono caps. No POI labels, no
         street names: the plot answers "where am I and where is the charger",
         and street names are what the driver's own maps app is for. */
      {
        id: 'places',
        type: 'symbol',
        source: 'plot',
        'source-layer': 'places',
        filter: ['in', ['get', 'kind'], ['literal', ['locality', 'neighbourhood']]],
        layout: {
          'text-field': ['get', 'name'],
          'text-font': [faces.mono],
          'text-size': 10.5,
          'text-letter-spacing': 0.17,
          'text-transform': 'uppercase',
          'text-max-width': 7,
          'text-padding': 8,
        },
        paint: {
          'text-color': t['ink-3'],
          'text-halo-color': t['paper-lo'],
          'text-halo-width': 1.4,
        },
      },
    ],
  };
}
