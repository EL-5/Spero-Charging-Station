import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Field } from '@/components/field';
import { Screen } from '@/components/screen';
import { Label, Words } from '@/components/type';
import { useTokens } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';
import { TAP, radius, space } from '@/theme';
import { formatGh } from '@/utils/msisdn';

export function Verify({ msisdn }: { msisdn: string }) {
  const t = useTokens();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function check() {
    setBusy(true);
    setProblem(null);

    const { error } = await supabase.auth.verifyOtp({ phone: msisdn, token: code, type: 'sms' });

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
        <Label variant="lab">Confirm</Label>
        <Words variant="h1" style={styles.title}>
          Six digits.
        </Words>
        <Words variant="body">Sent to {formatGh(msisdn)}.</Words>
      </View>

      <View style={styles.form}>
        <Label variant="lab_sm">Code</Label>
        <TextInput
          value={code}
          onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
          placeholder="------"
          placeholderTextColor={t['ink-dis']}
          keyboardType="number-pad"
          autoComplete="sms-otp"
          textContentType="oneTimeCode"
          accessibilityLabel="Six-digit code"
          style={[
            styles.input,
            { color: t.ink, backgroundColor: t['paper-hi'], borderColor: t.rule },
          ]}
        />
      </View>

      {problem ? (
        <View style={[styles.problem, { borderColor: t.rule, backgroundColor: t['paper-lo'] }]}>
          <Label variant="lab_sm" tone="stop-fig">
            That code did not work
          </Label>
          <Words variant="note" tone="ink-2">
            {problem}
          </Words>
        </View>
      ) : null}

      <Field
        label={busy ? 'Checking…' : 'Confirm'}
        tone="sun"
        disabled={code.length !== 6 || busy}
        onPress={check}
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
    fontFamily: 'AzeretMono_700Bold',
    fontSize: 26,
    letterSpacing: 8,
    textAlign: 'center',
  },
  problem: {
    marginTop: space['6'],
    padding: space['4'],
    borderWidth: StyleSheet.hairlineWidth * 2,
    gap: space['2'],
  },
  action: { marginTop: space['8'] },
});
