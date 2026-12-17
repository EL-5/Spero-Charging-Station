import { Link, router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { Label, Words } from '@/components/type';
import { useTokens } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';
import { TAP, radius, space } from '@/theme';
import { normaliseGh } from '@/utils/msisdn';

export function SignIn() {
  const t = useTokens();
  const [raw, setRaw] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const msisdn = normaliseGh(raw);

  async function send() {
    if (!msisdn) return;
    setBusy(true);
    setProblem(null);

    const { error } = await supabase.auth.signInWithOtp({ phone: msisdn });

    setBusy(false);
    if (error) {
      // The real message, not a shrug. The commonest one here is that the
      // project has no SMS provider configured, and hiding that behind
      // "something went wrong" wastes somebody an afternoon.
      setProblem(error.message);
      return;
    }
    router.push({ pathname: '/verify', params: { msisdn } });
  }

  return (
    <Screen act>
      <View style={styles.head}>
        <Label variant="lab">Spero Charge</Label>
        <Words variant="h1" style={styles.title}>
          Charge in Accra.
        </Words>
        <Words variant="body">
          Your number is your account. We send a five-digit code — no password to
          forget at a charger at night.
        </Words>
      </View>

      <View style={styles.form}>
        <Label variant="lab_sm">Mobile number</Label>
        <TextInput
          value={raw}
          onChangeText={setRaw}
          placeholder="0244 123 456"
          placeholderTextColor={t['ink-dis']}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          accessibilityLabel="Mobile number"
          style={[
            styles.input,
            {
              color: t.ink,
              backgroundColor: t['paper-hi'],
              borderColor: raw && !msisdn ? t.stop : t.rule,
              fontFamily: 'AzeretMono_500Medium',
            },
          ]}
        />
        {raw && !msisdn ? (
          <Words variant="note" tone="stop-fig">
            That is not a Ghanaian mobile number. Ten digits starting 0, or +233.
          </Words>
        ) : null}
      </View>

      {problem ? (
        <View style={[styles.problem, { borderColor: t.rule, backgroundColor: t['paper-lo'] }]}>
          <Label variant="lab_sm" tone="stop-fig">
            Could not send the code
          </Label>
          <Words variant="note" tone="ink-2" style={styles.problemBody}>
            {problem}
          </Words>
        </View>
      ) : null}

      {__DEV__ ? (
        <Link href="/dev-sign-in" style={styles.dev}>
          <Words variant="note" tone="ink-3">
            Development: sign in as the test driver →
          </Words>
        </Link>
      ) : null}

      <Button
        label={busy ? 'Sending…' : 'Send code'}
        tone="ink"
        disabled={!msisdn || busy}
        onPress={send}
        style={styles.action}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: space['3'], marginTop: space['10'] },
  title: { marginTop: space['2'] },
  form: { gap: space['2'], marginTop: space['12'] },
  input: {
    minHeight: TAP + space['2'],
    borderRadius: radius['r-tap'],
    borderWidth: StyleSheet.hairlineWidth * 2,
    paddingHorizontal: space['5'],
    fontSize: 19,
    letterSpacing: 1,
  },
  problem: {
    marginTop: space['6'],
    padding: space['4'],
    borderWidth: StyleSheet.hairlineWidth * 2,
    gap: space['2'],
  },
  problemBody: { lineHeight: 19.5 },
  dev: { marginTop: space['8'] },
  action: { marginTop: space['6'] },
});
