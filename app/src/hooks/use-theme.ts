/**
 * The theme, resolved. Screens ask for a role ("ink-3", "money"), never for a
 * ramp step — the ramps are the design system's private business.
 */
import { useAppearance } from '@/lib/appearance';
import { schemes, type Scheme } from '@/theme';

/** Paper or night, after the driver's own choice is taken into account. A
 *  screen asks for a role; which stock that role is printed on is settled
 *  here and nowhere else. */
export function useScheme(): Scheme {
  return useAppearance().scheme;
}

/** Every role in the current scheme. Both schemes carry the same role names,
 *  which design-system/check.py asserts, so this is safe to index freely. */
export function useTokens() {
  return schemes[useScheme()];
}
