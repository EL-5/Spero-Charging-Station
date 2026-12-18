import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * True when the phone has been asked for less motion.
 *
 * Every animation in this app reads this and holds still when it is true. It
 * is a setting the driver made deliberately, on their own phone, and it is not
 * ours to second-guess — a gauge that still glides for someone who asked for
 * stillness is a gauge that ignored them.
 */
export function useStill(): boolean {
  const [still, setStill] = useState(false);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((r) => {
      if (alive) setStill(!!r);
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (r) =>
      setStill(!!r),
    );
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  return still;
}
