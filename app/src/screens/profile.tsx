import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Label, Words } from '@/components/type';
import { useDriver } from '@/hooks/use-driver';
import { useTokens } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';
import { TAP, radius, space } from '@/theme';

/**
 * The only thing we ask for. The number is already the account; a name is so a
 * charger attendant and a receipt have something to call the driver.
 *
 * The error fires on submit and never while typing, and a failed save keeps
 * everything typed on the screen.
 */
export function Profile() {
  const t = useTokens();
  const { driver, reload } = useDriver();
  const [name, setName] = useState(driver?.first_name ?? '');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function save() {
    const clean = name.trim();
    if (!clean) {
      setProblem('We need something to call you.');
      return;
    }
    setBusy(true);
    setProblem(null);

    const { error } = await supabase
      .from('drivers')
      .update({ first_name: clean })
      .eq('id', driver?.id ?? '');

    setBusy(false);
    if (error) {
      setProblem(error.message);
      return;
    }
    await reload();
    router.replace('/garage');
  }

  return (
    <Screen act>
      <View style={styles.head}>
        <Label variant="lab">Your account</Label>
        <Words variant="h1" style={styles.title}>
          What should we call you?
        </Words>
        <Words variant="body">
          First name is enough. It appears on your receipts and nowhere a stranger
          can see it.
        </Words>
      </View>

      <View style={styles.form}>
        <Label variant="lab_sm">First name</Label>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Theophilus"
          placeholderTextColor={t['ink-dis']}
          autoCapitalize="words"
          autoComplete="given-name"
          accessibilityLabel="First name"
          style={[
            styles.input,
            { color: t.ink, backgroundColor: t['paper-hi'], borderColor: t.rule },
          ]}
        />
      </View>

      {problem ? <View style={styles.problem}><Notice title="Not saved" body={problem} /></View> : null}

      <Button
        label={busy ? 'Saving…' : 'Continue'}
        tone="ink"
        disabled={busy}
        onPress={save}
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
    fontFamily: 'Archivo_700Bold',
    fontSize: 19,
  },
  problem: { marginTop: space['6'] },
  action: { marginTop: space['8'] },
});
