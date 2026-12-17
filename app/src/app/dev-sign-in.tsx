import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { Label, Words } from '@/components/type';
import { supabase } from '@/lib/supabase';
import { space } from '@/theme';

/**
 * A DEVELOPMENT door, and nothing else.
 *
 * The product's sign-in is a phone OTP — the number is the account, the wallet
 * and the MoMo identity. That needs an SMS provider nobody has bought yet, and
 * without one no screen past sign-in could be built or verified at all.
 *
 * So one seeded persona gets an email account (scripts/create_dev_driver.py)
 * and this screen signs into it. It does not exist in a release build: Metro
 * folds the branch below and nothing renders. It must never grow a second user.
 */
export default function DevSignIn() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (!__DEV__) return <Redirect href="/sign-in" />;

  const email = process.env.EXPO_PUBLIC_DEV_DRIVER_EMAIL;
  const password = process.env.EXPO_PUBLIC_DEV_DRIVER_PASSWORD;

  async function go() {
    if (!email || !password) {
      setProblem(
        'No development account in .env. Run scripts/create_dev_driver.py --yes --env app/.env',
      );
      return;
    }
    setBusy(true);
    setProblem(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) {
      setProblem(error.message);
      return;
    }
    router.replace('/home');
  }

  return (
    <Screen act>
      <View style={styles.head}>
        <Label variant="lab">Development only</Label>
        <Words variant="h1" style={styles.title}>
          Sign in as the test driver.
        </Words>
        <Words variant="body">
          The real door is a phone code. It needs an SMS provider the project does not
          have yet, so this one exists to build against. It is not in a release build.
        </Words>
        <Words variant="note">{email ?? 'no account configured'}</Words>
      </View>

      {problem ? (
        <Words variant="note" tone="stop-fig" style={styles.problem}>
          {problem}
        </Words>
      ) : null}

      <Button
        label={busy ? 'Signing in…' : 'Sign in'}
        tone="ink"
        disabled={busy}
        onPress={go}
        style={styles.action}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: space['3'], marginTop: space['10'] },
  title: { marginTop: space['2'] },
  problem: { marginTop: space['6'] },
  action: { marginTop: space['8'] },
});
