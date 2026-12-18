import { useRef, useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputKeyPressEvent } from 'react-native';
import type { ComponentRef } from 'react';

import { useTokens } from '@/hooks/use-theme';
import { space } from '@/theme';

/**
 * The code, as the design system specifies it: real separate inputs, so iOS and
 * Android can fill it from the SMS without the driver reading it off a banner
 * and typing it in at a charger at night.
 *
 * It fails as a GROUP. A code is wrong as a code, not at digit three, so the
 * error state goes on the whole row and never on one cell.
 *
 * Accepted is NOT green. A code is not a thing that is ready, it is a thing
 * that is done — so the row fills with the ink slab and locks, which cannot be
 * mistaken for a merely filled cell.
 */
export function Otp({
  length,
  value,
  onChange,
  error = false,
  done = false,
  disabled = false,
}: {
  length: number;
  value: string;
  onChange: (next: string) => void;
  error?: boolean;
  done?: boolean;
  disabled?: boolean;
}) {
  const t = useTokens();
  const refs = useRef<(ComponentRef<typeof TextInput> | null)[]>([]);
  const [focused, setFocused] = useState<number | null>(null);

  const digits = Array.from({ length }, (_, i) => value[i] ?? '');

  function set(i: number, raw: string) {
    const typed = raw.replace(/\D/g, '');
    if (!typed) return;

    // A paste or an autofill arrives in one cell: spread it across the row.
    const next = (value.slice(0, i) + typed).slice(0, length);
    onChange(next);
    const land = Math.min(next.length, length - 1);
    refs.current[land]?.focus();
  }

  function back(i: number, e: TextInputKeyPressEvent) {
    if (e.nativeEvent.key !== 'Backspace') return;
    if (digits[i]) {
      onChange(value.slice(0, i) + value.slice(i + 1));
      return;
    }
    if (i > 0) {
      onChange(value.slice(0, i - 1));
      refs.current[i - 1]?.focus();
    }
  }

  return (
    <View style={styles.row} accessibilityLabel={`${length}-digit code`}>
      {digits.map((d, i) => {
        const filled = Boolean(d);
        return (
          <TextInput
            key={i}
            ref={(r) => {
              refs.current[i] = r;
            }}
            value={d}
            onChangeText={(v) => set(i, v)}
            onKeyPress={(e) => back(i, e)}
            onFocus={() => setFocused(i)}
            onBlur={() => setFocused(null)}
            keyboardType="number-pad"
            textContentType={i === 0 ? 'oneTimeCode' : 'none'}
            autoComplete={i === 0 ? 'sms-otp' : 'off'}
            maxLength={length}
            editable={!disabled && !done}
            accessibilityLabel={`Digit ${i + 1}`}
            style={[
              styles.digit,
              {
                backgroundColor: done ? t.ink : disabled ? 'transparent' : t['paper-hi'],
                color: done ? t.paper : error ? t['stop-fig'] : t.ink,
                borderBottomColor: error
                  ? t.stop
                  : disabled
                    ? t.rule
                    : done || filled || focused === i
                      ? t.ink
                      : t['rule-2'],
                borderStyle: disabled ? ('dashed' as const) : ('solid' as const),
              },
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space['2'] },
  digit: {
    /* SIX cells, not five, and six at the designed 52px overflows a 390pt
       screen by two pixels — and an iPhone SE by seventeen. So the cell is
       elastic with the designed width as its ceiling: it holds 52 wherever
       there is room and gives way where there is not, rather than pushing a
       digit off the edge of the phone. */
    flex: 1,
    maxWidth: 52,
    height: 60,
    borderBottomWidth: 2,
    textAlign: 'center',
    fontFamily: 'AzeretMono_700Bold',
    fontSize: 22,
    padding: 0,
  },
});
