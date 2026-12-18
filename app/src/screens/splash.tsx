import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Dock } from '@/components/chrome';
import { Flag } from '@/components/bits';
import { Emblem } from '@/components/emblem';
import { Label, Words } from '@/components/type';
import { useScheme, useTokens } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { space } from '@/theme';

/**
 * 01 · SPLASH — the emblem and the name, nothing else.
 *
 * Under a second on screen, so there is nothing on it to read. No spinner: a
 * progress ring on a 600 ms screen reads as a stall, and this screen IS the
 * loading state. It has no second one.
 *
 * Night drops the emblem entirely, exactly as the masthead does — the navy in
 * the supplied asset measures 1.75:1 on night stock and there is no reversed
 * version, so the mark is not used rather than altered. The name is promoted
 * and becomes the whole lockup.
 *
 * Nothing animates. No pulse, no draw-on, no brand film. A driver at 11% does
 * not want it.
 */
export function Splash() {
  const t = useTokens();
  const scheme = useScheme();
  const { ready, session } = useAuth();

  // Slow is a square reading, not a spinner. At 8 s it becomes the error.
  const [slow, setSlow] = useState(false);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const a = setTimeout(() => setSlow(true), 3000);
    const b = setTimeout(() => setStuck(true), 8000);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, []);

  if (ready && !stuck) return <Redirect href={session ? '/home' : '/onboarding'} />;

  return (
    <View style={[styles.fill, { backgroundColor: t.paper }]}>
      <View style={styles.middle}>
        <Emblem size={96} />
        <Label variant="lab_lg">Spero Charge</Label>
        {scheme === 'night' ? null : (
          <Words variant="note" style={styles.under}>
            Charging, Accra
          </Words>
        )}
        {slow && !stuck ? (
          <View style={styles.flag}>
            <Flag kind="off">Still connecting</Flag>
          </View>
        ) : null}
        {stuck ? (
          <View style={styles.msg}>
            <Words variant="h2">Cannot reach SPERO</Words>
            <Words variant="body">Check your data connection and try again.</Words>
          </View>
        ) : null}
      </View>

      <Label variant="lab" style={styles.foot}>
        Spero Energy Resources
      </Label>

      {stuck ? (
        <Dock>
          <Button label="Try again" tone="ink" onPress={() => setStuck(false)} />
        </Dock>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space['3'] },
  under: { marginTop: space['1'] },
  flag: { marginTop: space['6'] },
  msg: { marginTop: space['8'], alignItems: 'center', gap: space['2'], paddingHorizontal: space.gutter },
  foot: { textAlign: 'center', paddingBottom: space['10'] },
});
