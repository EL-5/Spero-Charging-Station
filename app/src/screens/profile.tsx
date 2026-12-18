import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Flag, Group, GroupHead, ListRow, Pager, Tip } from '@/components/bits';
import { Button } from '@/components/button';
import { Dock, NavBar } from '@/components/chrome';
import { Screen } from '@/components/screen';
import { Label, Words } from '@/components/type';
import { useDriver } from '@/hooks/use-driver';
import { useTokens } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';
import { TAP, space } from '@/theme';

/**
 * 03c · PROFILE SETUP — as little as possible.
 *
 * A first name, two optional fields, and the one fact that matters more than
 * any of them: the verified number is already the MoMo wallet, so there is no
 * payment to set up. No photo, no date of birth, no address — none of them
 * appears on a receipt or a session, so none of them is asked for.
 *
 * The name error fires on submit and never while typing, and a failed save
 * keeps everything typed on the screen.
 */
export function Profile() {
  const t = useTokens();
  const { driver, reload } = useDriver();

  const [first, setFirst] = useState(driver?.first_name ?? '');
  const [last, setLast] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [nameBad, setNameBad] = useState(false);
  const [emailBad, setEmailBad] = useState(false);

  async function save() {
    const clean = first.trim();
    const mail = email.trim();
    setNameBad(!clean);
    setEmailBad(Boolean(mail) && !/^[^@\s]+@[^@\s.]+\.[^@\s]+$/.test(mail));
    if (!clean || (mail && !/^[^@\s]+@[^@\s.]+\.[^@\s]+$/.test(mail))) return;

    setBusy(true);
    setProblem(null);

    /* NEVER '' FOR A UUID. This used to pass `driver?.id ?? ''`, which on a
       brand new account — where there is no driver row yet — reached Postgres
       as the empty string and came back as "invalid input syntax for type
       uuid". The driver saw a database error on the first screen after
       verifying their number. The row is created by the trigger in migration
       0017; if it is somehow not there yet, say so in words rather than
       asking Postgres to parse nothing. */
    if (!driver?.id) {
      setBusy(false);
      setProblem(
        'Your account is still being set up. Give it a moment and try again — nothing you typed has been lost.',
      );
      return;
    }

    const { error } = await supabase
      .from('drivers')
      .update({
        first_name: clean,
        ...(last.trim() ? { last_name: last.trim() } : null),
        ...(mail ? { email: mail } : null),
      })
      .eq('id', driver.id);

    setBusy(false);
    if (error) {
      setProblem(error.message);
      return;
    }
    await reload();
    router.replace('/garage');
  }

  function field(
    label: string,
    value: string,
    set: (v: string) => void,
    opts: { placeholder: string; hint?: string; bad?: boolean; mono?: boolean; auto?: 'given-name' | 'family-name' | 'email' },
  ) {
    return (
      <View style={styles.input}>
        <Label variant="lab">{label}</Label>
        <TextInput
          value={value}
          onChangeText={set}
          placeholder={opts.placeholder}
          placeholderTextColor={t['ink-3']}
          autoCapitalize={opts.auto === 'email' ? 'none' : 'words'}
          autoComplete={opts.auto}
          keyboardType={opts.auto === 'email' ? 'email-address' : 'default'}
          accessibilityLabel={label}
          style={[
            styles.inp,
            {
              color: t.ink,
              backgroundColor: t['paper-hi'],
              borderBottomColor: opts.bad ? t.stop : t['rule-2'],
              fontFamily: opts.mono ? 'AzeretMono_500Medium' : 'Archivo_700Bold',
            },
          ]}
        />
        {opts.hint ? (
          <Words variant="note" tone={opts.bad ? 'stop-fig' : 'ink-3'}>
            {opts.hint}
          </Words>
        ) : null}
      </View>
    );
  }

  return (
    <Screen
      head={
        <NavBar
          right={<Button label="Skip" tone="quiet" onPress={() => router.replace('/home')} />}
        />
      }
      dock={
        <Dock>
          <Button
            label={busy ? 'Saving…' : 'Continue'}
            tone="ink"
            disabled={!first.trim()}
            loading={busy}
            onPress={save}
          />
        </Dock>
      }
    >
      <View style={styles.step}>
        <Label variant="lab">Step 2 of 3</Label>
        <Pager of={3} at={2} />
      </View>

      <View style={styles.head}>
        <Words variant="h1">What should we call you?</Words>
        <Words variant="body">This is the name on your receipts.</Words>
      </View>

      <View style={styles.form}>
        {field('First name', first, setFirst, {
          placeholder: 'Your first name',
          hint: nameBad ? 'Enter the name you want on your receipts.' : undefined,
          bad: nameBad,
          auto: 'given-name',
        })}
        {field('Last name (optional)', last, setLast, {
          placeholder: 'Optional',
          auto: 'family-name',
        })}
        {field('Email (optional)', email, setEmail, {
          placeholder: 'name@example.com',
          hint: emailBad
            ? 'Add the @ and the part after it, like name@example.com.'
            : 'Only used to send receipts. We never email offers unless you ask.',
          bad: emailBad,
          mono: true,
          auto: 'email',
        })}
      </View>

      <GroupHead title="Payment" />
      <Group>
        <ListRow
          icon="card"
          title="MTN MoMo"
          sub={driver ? `··· ${driver.msisdn.slice(-4)} · this number` : null}
          right={<Flag kind="ok">Ready</Flag>}
        />
      </Group>
      <Words variant="note" style={styles.under}>
        Nothing to set up: the number you just verified is the wallet every charge settles against.
      </Words>
      <Button label="Use a different number for MoMo" tone="quiet" style={styles.quiet} />

      {problem ? (
        <View style={styles.gap}>
          <Tip kind="bad" icon="alert">
            {`${problem} Nothing you typed has been lost.`}
          </Tip>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  step: { gap: space['3'], marginTop: space['4'] },
  head: { gap: space['3'], marginTop: space['5'] },
  form: { gap: space['5'], marginTop: space['6'] },
  input: { gap: space['2'] },
  inp: {
    minHeight: TAP + space['2'],
    paddingHorizontal: space['4'],
    borderBottomWidth: 2,
    fontSize: 17,
  },
  under: { marginTop: space['2'] },
  quiet: { marginTop: space['1'] },
  gap: { marginTop: space['5'] },
});
