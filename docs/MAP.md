# The surveyed plot

The map in SPERO Charge is a drawing, not a map product with the colour turned
down. Paper ground, white blocks with a drawn edge, arterials at rule weight,
no points of interest, no street names, two kinds of label. Every colour comes
from the same theme the rest of the app is drawn with, so it turns over to
night stock with everything else.

That rules out every hosted map whose styling you rent. What it needs is a
renderer that takes an arbitrary style and a tile source nobody meters.

## What was chosen, and why

**Renderer — `@maplibre/maplibre-react-native` (MIT).** It takes any MapLibre
GL style JSON, which is what `src/lib/plot-style.ts` produces from the theme.
No account, no token in the app, no vendor. It cannot run in Expo Go, so the
plot appears on a development build and on a store build; `plot.web.tsx` keeps
the laptop preview working by saying the plot is a phone thing.

**Tiles — a Ghana extract of the Protomaps basemap, in your own object
storage.** The daily planet build is free and OpenStreetMap-licensed. You cut
the part of it that covers Ghana once, put the single file in Cloudflare R2,
and serve it. R2 charges nothing for egress.

**Served as ordinary `{z}/{x}/{y}.mvt`, not as PMTiles.** This is the part
worth understanding. A PMTiles archive can be read directly by a renderer that
speaks the format, but support for that in MapLibre's native SDKs is newer on
iOS than on Android and has had its own bugs. Protomaps' own serverless
function turns the archive into plain tile URLs, and their documentation is
explicit that *"A ZXY API is directly supported by web and native renderers
such as MapLibre, without needing the PMTiles client library."* So both
platforms take the same well-trodden path and the format question disappears.

**What was not chosen.** Mapbox would be free at SPERO's volume — 25,000
monthly active users before anything is owed — and Mapbox Studio is the best
styling tool there is. It costs a vendor SDK, a token shipped in the app and a
style that lives in their cloud, which is a lot of dependency for a map this
plain. Google cannot be made to look like this at all. MapTiler's free plan is
worded for non-commercial use and puts a logo on the map. **Stadia Maps
Starter, $20 a month, is the fallback if you would rather not host anything:**
same renderer, same style file, one URL changes.

## Standing it up

You need a Cloudflare account and the `pmtiles` CLI
(<https://github.com/protomaps/go-pmtiles>, or `brew install protomaps/tap/pmtiles`).

### 1. Cut the Ghana extract

Ghana's bounding box is roughly `-3.26,4.74,1.20,11.17`
(west, south, east, north). Take the current daily build and keep only that
box — the command reads the remote archive over range requests, so it
downloads only what it keeps.

```sh
# check what the current build is first
pmtiles show https://build.protomaps.com/20261011.pmtiles

pmtiles extract https://build.protomaps.com/20261011.pmtiles ghana.pmtiles \
  --bbox=-3.26,4.74,1.20,11.17 --maxzoom=15

pmtiles verify ghana.pmtiles
```

Each zoom level roughly doubles the file. Zoom 15 is enough to see individual
buildings, which is what the plot draws at its closest; if the file is larger
than you want, 14 still reads well at the sizes SPERO uses.

### 2. Put it in R2

Make a bucket (`spero-tiles`), upload `ghana.pmtiles` to it, and keep it
private — the Worker is what reads it.

### 3. Deploy the tile Worker

Protomaps ships one in the `serverless/` directory of
<https://github.com/protomaps/PMTiles>. Point it at the bucket and deploy it to
a route of your own, for example `tiles.spero.gh`.

### 4. Tell the app

In `app/.env`:

```
EXPO_PUBLIC_TILES_URL=https://tiles.spero.gh/ghana/{z}/{x}/{y}.mvt
```

The braces are literal — MapLibre substitutes them. Until this is set, every
screen that would draw a plot says so instead of showing a grey rectangle.

### 5. Labels

Place names are drawn in Azeret Mono, which means the renderer needs a glyph
set. Set `EXPO_PUBLIC_GLYPHS_URL` to a PBF glyph endpoint
(`.../{fontstack}/{range}.pbf`) built from the same font. Without it the names
do not draw; everything else does, which is why it is a separate switch.

## Afterwards

* **Attribution is not optional.** The basemap is an OpenStreetMap Produced
  Work under ODbL. `TILE_CREDIT` in `plot-style.ts` is drawn over the plot in
  the product's own type rather than as a renderer badge; do not remove it.
* **Rebuild the extract when you want newer data.** Nothing updates on its own.
  A new cut and an upload is the whole job.
* **The style is code, not a file in someone's cloud.** Changing how the plot
  looks is a change to `plot-style.ts`, reviewed like any other change, and it
  stays in step with the theme because it reads from it.
