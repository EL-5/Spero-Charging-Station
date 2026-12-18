/**
 * What a bay's QR code says, and what we are willing to believe it says.
 *
 * The codes on the units are printed once and live outdoors for years, so this
 * reads MORE shapes than we print rather than fewer: whatever is on the oldest
 * sticker still has to work. It accepts the bay id on its own, a deep link, an
 * https link with the id anywhere in the path or query, and any of those with
 * the stray whitespace a scanner sometimes returns.
 *
 * What it will NOT do is guess. A code it does not recognise returns null and
 * the driver is offered the keypad, because sending someone to the wrong bay is
 * worse than asking them to read four characters off the cabinet.
 */

/** SPR-ACC-01 — network, site, bay. Three letters for the site, two digits. */
const BAY = /\bSPR-[A-Z]{3}-\d{2}\b/;

export function bayFromCode(raw: string | null | undefined): string | null {
  if (!raw) return null;
  // Scanners return trailing newlines, and some encode the id lower-case.
  const text = raw.trim().toUpperCase();
  if (!text || text.length > 300) return null;
  const m = BAY.exec(text);
  return m ? m[0] : null;
}

/** Is what the driver is typing a bay id yet? Used to enable the button. */
export function isBayId(text: string): boolean {
  return bayFromCode(text) === text.trim().toUpperCase();
}

/** 'spr acc 01' / 'SPRACC01' → 'SPR-ACC-01'. People type what they see without
 *  the hyphens, and refusing that is pedantry rather than safety. */
export function tidyBayId(text: string): string {
  const bare = text.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const m = /^SPR([A-Z]{3})(\d{2})$/.exec(bare);
  return m ? `SPR-${m[1]}-${m[2]}` : text.toUpperCase();
}
