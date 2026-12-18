import { bayFromCode, isBayId, tidyBayId } from '@/lib/bay-code';

describe('reading a bay code', () => {
  it('reads the bare id', () => {
    expect(bayFromCode('SPR-ACC-01')).toBe('SPR-ACC-01');
  });

  it('reads it out of an https link', () => {
    expect(bayFromCode('https://spero.gh/b/SPR-MAL-07')).toBe('SPR-MAL-07');
  });

  it('reads it out of a deep link and a query string', () => {
    expect(bayFromCode('sperocharge://bay/SPR-TEM-12')).toBe('SPR-TEM-12');
    expect(bayFromCode('https://spero.gh/start?bay=SPR-RDG-03&v=2')).toBe('SPR-RDG-03');
  });

  it('forgives the whitespace and case a scanner returns', () => {
    expect(bayFromCode('  spr-acc-02\n')).toBe('SPR-ACC-02');
  });

  it('refuses what it does not recognise rather than guessing', () => {
    for (const bad of ['', '   ', 'SPR-ACC-1', 'SPR-AC-01', 'ACC-01', 'https://example.com',
                       'SPR-ACC-011', 'DROP TABLE sessions']) {
      expect(bayFromCode(bad)).toBeNull();
    }
  });

  it('refuses a code long enough to be an attack rather than a sticker', () => {
    expect(bayFromCode('SPR-ACC-01'.padEnd(400, 'x'))).toBeNull();
  });
});

describe('typing one by hand', () => {
  it('accepts what someone reads off the cabinet without hyphens', () => {
    expect(tidyBayId('spr acc 01')).toBe('SPR-ACC-01');
    expect(tidyBayId('SPRACC01')).toBe('SPR-ACC-01');
  });

  it('leaves something it cannot tidy alone, so the driver sees their own typing', () => {
    expect(tidyBayId('what')).toBe('WHAT');
  });

  it('knows when there is enough to go on', () => {
    expect(isBayId('SPR-ACC-01')).toBe(true);
    expect(isBayId('SPR-ACC-0')).toBe(false);
  });
});
