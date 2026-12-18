/**
 * WHERE THE PHONE IS.
 *
 * One hook, asked for once, so no screen has to think about permission. It
 * returns a position or null, and null is a first-class answer: a driver who
 * declines location gets dashes where distances would be, and every screen
 * already copes with that because it has had to since the sites had no
 * coordinates at all.
 *
 * Permission is requested when a screen that uses distance first mounts, not
 * at launch. A permission prompt on a splash screen, before the product has
 * shown what it is for, is how an app gets a No it never recovers from.
 */
import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';

import type { Point } from '@/lib/distance';

export type Where = {
  at: Point | null;
  /** The phone said no, or the question could not be asked. */
  denied: boolean;
  loading: boolean;
  /** Ask again — for a driver who changed their mind in Settings. */
  retry: () => void;
};

export function useWhere(): Where {
  const [at, setAt] = useState<Point | null>(null);
  const [denied, setDenied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    let live = true;
    setLoading(true);

    void (async () => {
      try {
        const { granted } = await Location.requestForegroundPermissionsAsync();
        if (!live) return;
        if (!granted) {
          setDenied(true);
          setAt(null);
          setLoading(false);
          return;
        }

        /* Balanced accuracy, not Highest. A charger 2.4 km away is 2.4 km away
           whether the fix is good to 10 m or 100 m, and Highest keeps the GPS
           radio awake on a phone whose battery is the reason the driver is
           here. */
        const fix = await Location.getLastKnownPositionAsync().then(
          (last) =>
            last ??
            Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
        );
        if (!live) return;
        setDenied(false);
        setAt(fix ? { lat: fix.coords.latitude, lon: fix.coords.longitude } : null);
      } catch {
        /* A fix that cannot be taken is the same as one that was refused, as
           far as every screen reading this is concerned: there is no distance
           to show and nothing is invented in its place. */
        if (live) {
          setDenied(true);
          setAt(null);
        }
      } finally {
        if (live) setLoading(false);
      }
    })();

    return () => {
      live = false;
    };
  }, [attempt]);

  return { at, denied, loading, retry };
}
