import { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';

import { useStill } from '@/hooks/use-still';
import { motion } from '@/theme';

/**
 * The one easing curve in the system, read out of the token rather than typed
 * again here. If the token changes, every animation changes with it; if it is
 * ever malformed, we fall back to a plain decelerating cubic rather than
 * throwing in front of a driver.
 */
const BEZIER = /^cubic-bezier\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*\)$/;

export const EASE = (() => {
  const m = BEZIER.exec(motion.ease);
  return m ? Easing.bezier(+m[1], +m[2], +m[3], +m[4]) : Easing.out(Easing.cubic);
})();

/**
 * A number that glides to its new value instead of jumping to it.
 *
 * Readings arrive from the charger every fifteen to sixty seconds, so what
 * this smooths is the *redraw*, not the data: the gauge takes 180ms to travel
 * to the figure the charger actually reported, and then sits there until the
 * next one. It never invents a value between readings — a gauge that crept
 * upward on its own would be claiming to know something it does not.
 *
 * The first value is set, not animated, so nothing sweeps up from zero when a
 * screen opens on a charge already in progress.
 */
export function useEased(value: number, duration: number = motion.state) {
  const still = useStill();
  const v = useRef(new Animated.Value(value)).current;
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      v.setValue(value);
      return;
    }
    if (still) {
      v.setValue(value);
      return;
    }
    const run = Animated.timing(v, {
      toValue: value,
      duration,
      easing: EASE,
      // A percentage width cannot be driven on the native thread.
      useNativeDriver: false,
    });
    run.start();
    return () => run.stop();
  }, [value, still, duration, v]);

  return v;
}
