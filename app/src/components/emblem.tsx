import { Image, type ImageStyle } from 'react-native';

import { useScheme } from '@/hooks/use-theme';

/**
 * The brand marks, reproduced unaltered. They are never redrawn, recoloured or
 * placed on a plate — the logo is reproduced or it is absent.
 *
 * ON NIGHT STOCK THE MARK IS DROPPED. The navy dome in the supplied asset
 * measures 1.75:1 against the night ground and there is no reversed version to
 * swap in, so the mark is not used rather than altered; the name in tracked
 * mono caps becomes the whole lockup instead. Every caller must therefore cope
 * with this rendering nothing.
 */
export function Emblem({ size = 24, style }: { size?: number; style?: ImageStyle }) {
  if (useScheme() === 'night') return null;
  return (
    <Image
      source={require('../../assets/spero-mark.png')}
      style={[{ width: size, height: size }, style]}
      resizeMode="contain"
      accessibilityLabel="SPERO"
    />
  );
}

/** The full lockup: emblem, wordmark and the company line beneath it. */
export function Lockup({ width = 232 }: { width?: number }) {
  if (useScheme() === 'night') return null;
  return (
    <Image
      source={require('../../assets/spero-logo.png')}
      style={{ width, height: width * (261 / 879) }}
      resizeMode="contain"
      accessibilityLabel="Spero Energy Resources Limited"
    />
  );
}
