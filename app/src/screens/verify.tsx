import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { Otp } from '@/components/otp';
import { Screen } from '@/components/screen';
import { Label, Words } from '@/components/type';
import { supabase } from '@/lib/supabase';
import { space } from '@/theme';

/** The design system specifies five, and the project's auth is set to match. */
export const CODE_LENGTH = 5;
import { formatGh } from '@/utils/msisdn';

export function Verify({ msisdn }: { msisdn: string }) {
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
          Five digits.
        </Words>
        <Words variant="body">Sent to {formatGh(msisdn)}.</Words>
      </View>

      <View style={styles.form}>
        <Label variant="lab_sm">Code</Label>
        <Otp
          length={CODE_LENGTH}
          value={code}
          onChange={setCode}
          error={Boolean(problem)}
          disabled={busy}
        />
      </View>

      {problem ? (
        <View style={styles.problem}>
          <Notice title="That code did not work" body={problem} />
        </View>
      ) : null}

      <Button
        label={busy ? 'Checking…' : 'Confirm'}
        tone="ink"
        disabled={code.length !== CODE_LENGTH || busy}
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
  problem: { marginTop: space['6'] },
  action: { marginTop: space['8'] },
});
