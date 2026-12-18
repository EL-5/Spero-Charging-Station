import * as Network from 'expo-network';
import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Flag } from '@/components/bits';
import { Button } from '@/components/button';
import { Dock } from '@/components/chrome';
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
 *
 * THE THREE STOPPED STATES. At 3 s the screen admits it is slow. At 8 s it
 * stops and says which of two things went wrong, and the difference is not
 * guessed: the phone is asked whether it has a network at all. Offline is a
 * different sentence and a different way out from unreachable, because a
 * driver who is offline is not waiting for us.
 */

type Stop = null | 'error' | 'offline';

export function Splash() {
  const t = useTokens();
  const scheme = useScheme();
  const { ready, session } = useAuth();

  const [slow, setSlow] = useState(false);
  const [stop, setStop] = useState<Stop>(null);

  useEffect(() => {
    const a = setTimeout(() => setSlow(true), 3000);
    const b = setTimeout(async () => {
      // Ask the phone rather than infer. If the question itself fails, the
      // honest answer is the one that claims less: we could not reach SPERO.
      try {
        const net = await Network.getNetworkStateAsync();
        const up = net.isConnected !== false && net.isInternetReachable !== false;
        setStop(up ? 'error' : 'offline');
      } catch {
        setStop('error');
      }
    }, 8000);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, []);

  if (ready && !stop) return <Redirect href={session ? '/home' : '/onboarding'} />;

  const MSG: Record<Exclude<Stop, null>, [string, string]> = {
    error: ['Cannot reach SPERO', 'Check your data connection and try again.'],
    offline: [
      'Cannot reach SPERO',
      session
        ? 'You are offline. Your last balance and saved stations are still here.'
        : 'You are offline. Signing in needs a connection, so this one has to wait.',
    ],
  };
  const msg = stop ? MSG[stop] : null;

  function again() {
    setSlow(false);
    setStop(null);
  }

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
        {slow && !stop ? (
          <View style={styles.flag}>
            <Flag kind="off">Still connecting</Flag>
          </View>
        ) : null}
        {msg ? (
          <View style={styles.msg}>
            <Words variant="h2">{msg[0]}</Words>
            <Words variant="body" style={styles.msgBody}>
              {msg[1]}
            </Words>
          </View>
        ) : null}
      </View>

      <Label variant="lab" style={styles.foot}>
        Spero Energy Resources
      </Label>

      {stop === 'error' ? (
        <Dock>
          <Button label="Try again" tone="ink" onPress={again} />
          {session ? (
            <View style={styles.quiet}>
              <Button label="Continue offline" tone="quiet" onPress={() => router.replace('/home')} />
            </View>
          ) : null}
        </Dock>
      ) : null}

      {stop === 'offline' ? (
        <Dock>
          {session ? (
            <Button
              label="Continue offline"
              tone="ink"
              onPress={() => router.replace('/home')}
            />
          ) : null}
          <View style={styles.quiet}>
            <Button label="Try again" tone={session ? 'quiet' : 'ink'} onPress={again} />
          </View>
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
  msg: {
    marginTop: space['8'],
    alignItems: 'center',
    gap: space['2'],
    paddingHorizontal: space.gutter,
  },
  msgBody: { textAlign: 'center' },
  foot: { textAlign: 'center', paddingBottom: space['10'] },
  quiet: { flexDirection: 'row', justifyContent: 'center' },
});
