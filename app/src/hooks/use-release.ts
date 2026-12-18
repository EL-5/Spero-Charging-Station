/**
 * IS THIS BUILD STILL ALLOWED TO START A CHARGE?
 *
 * `app_releases` carries a floor per platform. A build below it is stopped on
 * the splash screen with no way past, which is the only dead end in the
 * product and is deliberate: an app that can open a session it cannot close,
 * or quote a price that is no longer the tariff, is worse than an app that
 * will not open.
 *
 * Everything here fails open. A floor that cannot be read is not a reason to
 * lock a driver out of a charger at 23:00 — if the check itself is broken,
 * the app carries on and the gateway's own rules still stand behind it.
 */
import Constants from 'expo-constants';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

/** This build, as app.json names it. */
export const APP_VERSION: string =
  Constants.expoConfig?.version ?? Constants.nativeAppVersion ?? '0.0.0';

/** Numeric compare on a dotted version. Returns <0, 0 or >0, and treats a
 *  missing or malformed part as zero rather than throwing — a bad row in the
 *  table must not take the app down with it. */
export function compareVersions(a: string, b: string): number {
  const A = a.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const B = b.split('.').map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(A.length, B.length); i += 1) {
    const d = (A[i] ?? 0) - (B[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

type Release = { min_version: string; latest_version: string; reason: string | null };

export function useRelease() {
  const [tooOld, setTooOld] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let live = true;
    const platform = Platform.OS === 'ios' ? 'ios' : 'android';

    void supabase
      .from('app_releases')
      .select('min_version, latest_version, reason')
      .eq('platform', platform)
      .maybeSingle<Release>()
      .then(({ data, error }) => {
        if (!live) return;
        setChecked(true);
        if (error || !data) return; // fails open, on purpose
        setTooOld(compareVersions(APP_VERSION, data.min_version) < 0);
        setReason(data.reason);
      });

    return () => {
      live = false;
    };
  }, []);

  return { tooOld, reason, checked, version: APP_VERSION };
}
