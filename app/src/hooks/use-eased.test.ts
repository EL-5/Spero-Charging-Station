import { EASE } from '@/hooks/use-eased';
import { motion } from '@/theme';

/**
 * The gauge's feel is a token, not a hand-typed curve. These prove the token
 * is still shaped like a curve we can read, and that the curve we read out of
 * it is the front-loaded one the system asks for — quick to leave, slow to
 * arrive — rather than the linear fallback.
 */

describe('the easing token', () => {
  it('is a cubic-bezier with four numbers', () => {
    expect(motion.ease).toMatch(
      /^cubic-bezier\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*\)$/,
    );
  });

  it('is the 180ms state duration that the gauge travels over', () => {
    expect(motion.state).toBe(180);
  });
});

describe('the curve it parses to', () => {
  it('starts at nothing and ends at everything', () => {
    expect(EASE(0)).toBeCloseTo(0, 5);
    expect(EASE(1)).toBeCloseTo(1, 5);
  });

  it('is front-loaded — most of the travel happens early', () => {
    // A linear curve would read 0.5 here. .2/.8 control points put the gauge
    // most of the way there by halfway, which is what makes it read as
    // settling rather than sliding.
    expect(EASE(0.5)).toBeGreaterThan(0.75);
  });

  it('never overshoots the reading', () => {
    for (let t = 0; t <= 1.0001; t += 0.05) {
      const v = EASE(t);
      expect(v).toBeGreaterThanOrEqual(-0.0001);
      expect(v).toBeLessThanOrEqual(1.0001);
    }
  });

  it('only ever moves forward', () => {
    let last = -1;
    for (let t = 0; t <= 1.0001; t += 0.05) {
      const v = EASE(t);
      expect(v).toBeGreaterThanOrEqual(last - 0.0001);
      last = v;
    }
  });
});
