/**
 * Formatting only. Nothing here computes a charge: `session_charges` is written
 * once by the close trigger from the tariff in force when the session started,
 * and `total = energy + fee + idle` is a CHECK constraint. The app's job is to
 * display what the database decided, to the cedi and pesewa it decided it in.
 */
export function ghs(amount: number | string | null | undefined): string {
  if (amount === null || amount === undefined) return '—';
  const n = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(n)) return '—';
  return n.toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function kwh(value: number | string | null | undefined, places = 1): string {
  if (value === null || value === undefined) return '—';
  const n = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(n)) return '—';
  return n.toFixed(places);
}
