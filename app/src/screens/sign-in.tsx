import { Link, router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Tip } from '@/components/bits';
import { Button } from '@/components/button';
import { Dock, NavBar } from '@/components/chrome';
import { Lockup } from '@/components/emblem';
import { Screen } from '@/components/screen';
import { Label, Words } from '@/components/type';
import { useTokens } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';
import { TAP, space } from '@/theme';

/** Nine digits after +233. The prefix is furniture, never a value. */
const LOCAL = /^[1-9]\d{8}$/;

/**
 * 03 · SIGN IN — one field, and the field is the account.
 *
 * There is no password anywhere in this product: the number is the account,
 * the wallet and the MoMo identity. So the number is the one figure on the
 * screen and it is set at board size, while +233 sits at label size in label
 * ink because it is furniture and never a value. No country picker — this
 * product is Ghana only.
 *
 * The MoMo PIN sentence is on this screen rather than buried in a policy: it
 * is the sentence that decides whether a first-time user continues.
 */
export function SignIn() {
  const t = useTokens();
  const [local, setLocal] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const digits = local.replace(/\D/g, '');
  const ready = LOCAL.test(digits);
  const tooShort = digits.length > 0 && digits.length < 9;
  const badPrefix = digits.length === 9 && !ready;

  async function send() {
    if (!ready) return;
    setBusy(true);
    setProblem(null);

    const { error } = await supabase.auth.signInWithOtp({ phone: `+233${digits}` });

    setBusy(false);
    if (error) {
      // The real message, not a shrug. The commonest one here is that the
      // project has no SMS provider configured, and hiding that behind
      // "something went wrong" wastes somebody an afternoon.
      setProblem(error.message);
      return;
    }
    router.push({ pathname: '/verify', params: { msisdn: `+233${digits}` } });
  }

  return (
    <Screen
      head={<NavBar onBack={() => router.replace('/onboarding')} />}
      dock={
        <Dock>
          <Button
            label={busy ? 'Sending…' : 'Continue'}
            tone="ink"
            disabled={!ready}
            loading={busy}
            onPress={send}
          />
          <Words variant="note" style={styles.legal}>
            By continuing you agree to the Terms and the Privacy Notice.
          </Words>
        </Dock>
      }
    >
      <View style={styles.head}>
        <Lockup width={210} />
        <Words variant="h1" style={styles.title}>
          Enter your phone number
        </Words>
        <Words variant="body">
          Your number is your SPERO account and your MoMo wallet. We send a five-digit code to
          confirm it.
        </Words>
      </View>

      <View style={styles.form}>
        <Label variant="lab">Phone number</Label>
        <View
          style={[
            styles.inp,
            {
              backgroundColor: t['paper-hi'],
              borderBottomColor: tooShort || badPrefix ? t.stop : t['rule-2'],
            },
          ]}
        >
          <Label variant="lab" style={styles.prefix}>
            +233
          </Label>
          <TextInput
            value={local}
            onChangeText={setLocal}
            placeholder="24 000 0000"
            placeholderTextColor={t['ink-3']}
            keyboardType="number-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            accessibilityLabel="Phone number after +233"
            style={[styles.field, { color: t.ink }]}
          />
        </View>
        <Words variant="note" tone={tooShort || badPrefix ? 'stop-fig' : 'ink-3'}>
          {tooShort
            ? 'A Ghanaian mobile number is 9 digits after +233.'
            : badPrefix
              ? 'That is not a Ghanaian mobile number. Check the first two digits.'
              : 'We send a five-digit code to this number.'}
        </Words>
      </View>

      {problem ? (
        <View style={styles.gap}>
          <Tip kind="bad" icon="alert">
            {problem}
          </Tip>
        </View>
      ) : null}

      {__DEV__ ? (
        <Link href="/dev-sign-in" style={styles.dev}>
          <Words variant="note" tone="ink-3">
            Development: sign in as the test driver →
          </Words>
        </Link>
      ) : null}

      <View style={styles.foot}>
        <Tip icon="shield">
          SPERO never asks for your MoMo PIN. You approve every payment on your own phone.
        </Tip>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: space['4'], marginTop: space['6'] },
  title: { marginTop: space['2'] },
  form: { gap: space['2'], marginTop: space['8'] },
  inp: {
    minHeight: TAP + space['2'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    paddingHorizontal: space['4'],
    borderBottomWidth: 2,
  },
  prefix: { paddingTop: 2 },
  field: {
    flex: 1,
    fontFamily: 'AzeretMono_700Bold',
    fontSize: 26,
    letterSpacing: 1,
    padding: 0,
  },
  dev: { marginTop: space['6'] },
  gap: { marginTop: space['5'] },
  foot: { marginTop: space['10'] },
  legal: { textAlign: 'center' },
});
