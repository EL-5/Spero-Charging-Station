/**
 * The theme, resolved. Screens ask for a role ("ink-3", "money"), never for a
 * ramp step — the ramps are the design system's private business.
 */
import { useColorScheme } from 'react-native';

import { schemes, type Scheme } from '@/theme';

export function useScheme(): Scheme {
  return useColorScheme() === 'dark' ? 'night' : 'paper';
}

/** Every role in the current scheme. Both schemes carry the same role names,
 *  which design-system/check.py asserts, so this is safe to index freely. */
export function useTokens() {
  return schemes[useScheme()];
}
