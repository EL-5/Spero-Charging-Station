/**
 * HOW FAR, AND HOW LONG.
 *
 * Both figures in this product are derived, not fetched. There is no routing
 * service and no geocoder anywhere in SPERO, because the prototype never asked
 * for one: distance is the straight line between two points on the earth, and
 * drive time is that distance at the speed Accra traffic actually averages.
 *
 * That is a deliberately modest claim and the screens make it out loud — the
 * navigation screen names the 24 km/h it used. A routing API would give a
 * better number and would also give SPERO a bill, a key to rotate and a
 * dependency that fails on the one morning the network is busiest. When Spero
 * wants turn-by-turn, that is a different feature with a different answer.
 */

/** What Accra traffic averages. The prototype's figure, and it is stated on
 *  screen wherever a time derived from it appears. */
export const ACCRA_KMH = 24;

const R_KM = 6371;
const rad = (d: number) => (d * Math.PI) / 180;

export type Point = { lat: number; lon: number };

/** Great-circle distance in kilometres. Haversine, which is accurate to well
 *  under a metre at city scale — far finer than the landmark centroids the
 *  sites carry, so the error that matters is in the data, not here. */
export function kmBetween(a: Point, b: Point): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R_KM * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Minutes at {@link ACCRA_KMH}, never less than one — "0 min away" reads as
 *  broken, and nothing in this city is zero minutes away. */
export function driveMins(km: number): number {
  return Math.max(1, Math.round((km / ACCRA_KMH) * 60));
}

/** The figure as a driver reads it: one decimal under 10 km, whole numbers
 *  above, because 12.7 km is false precision on a straight-line estimate. */
export function fmtKm(km: number | null): string {
  if (km == null || !Number.isFinite(km)) return '—';
  return km < 10 ? km.toFixed(1) : String(Math.round(km));
}

/**
 * Distance and time to a site, or nulls. Returns nulls rather than guesses
 * when either end is unknown — a site with no position, or a phone that has
 * not been given permission.
 */
export function wayTo(
  from: Point | null,
  to: { lat: number | null; lon: number | null } | null | undefined,
): { km: number | null; mins: number | null } {
  if (!from || !to || to.lat == null || to.lon == null) return { km: null, mins: null };
  const km = kmBetween(from, { lat: to.lat, lon: to.lon });
  return { km, mins: driveMins(km) };
}
