/**
 * Ghanaian mobile numbers, normalised to E.164 — because `drivers.msisdn` is
 * unique and a driver who signs up as 0244... and back in as +233244... would
 * otherwise become two people with two wallets.
 */
const GH = '+233';

export function normaliseGh(input: string): string | null {
  const digits = input.replace(/[^\d+]/g, '');

  // 0244123456 → +233244123456
  if (/^0\d{9}$/.test(digits)) return GH + digits.slice(1);
  // 233244123456 or +233244123456
  if (/^\+?233\d{9}$/.test(digits)) return GH + digits.replace(/^\+?233/, '');
  // 244123456 — typed without the trunk zero. The leading digit cannot be 0:
  // "024412345" is a nine-digit number one short, not a number missing its
  // trunk zero, and silently turning it into +233024412345 would hand the
  // driver a wallet under a number that cannot receive the code.
  if (/^[1-9]\d{8}$/.test(digits)) return GH + digits;

  return null;
}

/** 0244 123 456 — grouped the way a Ghanaian reads it back off a SIM pack. */
export function formatGh(e164: string): string {
  const m = /^\+233(\d{3})(\d{3})(\d{3})$/.exec(e164);
  return m ? `0${m[1]} ${m[2]} ${m[3]}` : e164;
}
