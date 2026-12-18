import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SplitAct, Tip } from '@/components/bits';
import { Button } from '@/components/button';
import { Dock, NavBar } from '@/components/chrome';
import { Otp } from '@/components/otp';
import { Screen } from '@/components/screen';
import { Label, Words } from '@/components/type';
import { supabase } from '@/lib/supabase';
import { formatGh } from '@/utils/msisdn';
import { space } from '@/theme';

/** The design system specifies five, and the project's auth is set to match. */
export const CODE_LENGTH = 5;

/** Three wrong codes and the number is locked, as the prototype has it. */
const TRIES = 3;
const RESEND_AFTER = 42;

/**
 * 03b · VERIFY.
 *
 * The real work here is the half of the job where the code does not arrive.
 * SMS is slow on some Ghanaian networks and sometimes never comes, so: the
 * number it was sent to is on the screen, because the commonest failure is a
 * typo on the screen before this one; Change number sits directly under it;
 * the resend state is a plain tabular line and never a menu; and the locked
 * state keeps two ways out instead of being a wall.
 */
export function Verify({ msisdn }: { msisdn: string }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [left, setLeft] = useState(RESEND_AFTER);

  useEffect(() => {
    if (left <= 0) return;
    const t = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    return () => clearInterval(t);
  }, [left]);

  const locked = wrong >= TRIES;

  async function check() {
    setBusy(true);
    setProblem(null);

    const { error } = await supabase.auth.verifyOtp({ phone: msisdn, token: code, type: 'sms' });

    setBusy(false);
    if (error) {
      setWrong((n) => n + 1);
      setCode(''); // the whole code was wrong, not one digit of it
      setProblem(error.message);
      return;
    }
    router.replace('/profile');
  }

  async function resend() {
    setLeft(RESEND_AFTER);
    setProblem(null);
    const { error } = await supabase.auth.signInWithOtp({ phone: msisdn });
    if (error) setProblem(error.message);
  }

  return (
    <Screen
      head={<NavBar onBack={() => router.replace('/sign-in')} />}
      dock={
        locked ? undefined : (
          <Dock>
            <Button
              label={busy ? 'Checking…' : 'Verify'}
              tone="ink"
              disabled={code.length !== CODE_LENGTH}
              loading={busy}
              onPress={check}
            />
          </Dock>
        )
      }
    >
      <View style={styles.head}>
        <Words variant="h1">Enter the 5-digit code</Words>
        <Words variant="body">{`Sent by SMS to ${formatGh(msisdn)}.`}</Words>
        <Button label="Change number" tone="quiet" onPress={() => router.replace('/sign-in')} />
      </View>

      {locked ? (
        <>
          <View style={styles.gap}>
            <Tip kind="bad" icon="alert">
              This number is locked for 15 minutes. Too many wrong codes.
            </Tip>
          </View>
          <View style={styles.gap}>
            <SplitAct
              left="Change number"
              right="Contact SPERO"
              onLeft={() => router.replace('/sign-in')}
            />
          </View>
        </>
      ) : (
        <>
          <View style={styles.form}>
            <Otp
              length={CODE_LENGTH}
              value={code}
              onChange={setCode}
              error={wrong > 0 && code.length === 0}
              disabled={busy}
            />
            {wrong > 0 ? (
              <Words variant="note" tone="stop-fig">
                {wrong === TRIES - 1
                  ? 'One try left before we lock this number for 15 minutes.'
                  : 'That code is not right. Check the SMS and type it again.'}
              </Words>
            ) : null}
          </View>

          <View style={styles.resend}>
            {left > 0 ? (
              <Label variant="lab">{`Resend code in 0:${`${left}`.padStart(2, '0')}`}</Label>
            ) : (
              <Button label="Resend code" tone="quiet" onPress={resend} />
            )}
          </View>

          {problem ? (
            <View style={styles.gap}>
              <Tip kind="bad" icon="alert">
                {problem}
              </Tip>
            </View>
          ) : null}

          <View style={styles.foot}>
            <Tip icon="info">
              SMS can take a minute on some networks. Keep this screen open — we fill the code in
              for you.
            </Tip>
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: space['3'], marginTop: space['6'] },
  form: { gap: space['3'], marginTop: space['8'] },
  resend: { marginTop: space['5'] },
  gap: { marginTop: space['5'] },
  foot: { marginTop: space['10'] },
});
