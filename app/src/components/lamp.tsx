import { StyleSheet, View } from 'react-native';

import { Label } from '@/components/type';
import { useTokens } from '@/hooks/use-theme';
import { space } from '@/theme';

/**
 * A square flag and a word. Square, not round: round means tappable in this
 * system, and a state is a fact, not a control.
 *
 * The public states are the database's own — v_bays_public.public_state — so
 * the app never invents a status the estate does not have.
 */
export type PublicState =
  | 'free'
  | 'in_use'
  | 'faulted'
  | 'offline'
  | 'closed'
  | 'unpublished'
  | 'retired';

const WORD: Record<PublicState, string> = {
  free: 'Free',
  in_use: 'In use',
  faulted: 'Fault',
  offline: 'Not answering',
  closed: 'Closed',
  unpublished: 'Not open yet',
  retired: 'Retired',
};

const TONE: Record<PublicState, 'ready' | 'ink-3' | 'stop-fig' | 'caution-fig' | 'off'> = {
  free: 'ready',
  in_use: 'ink-3',
  faulted: 'stop-fig',
  offline: 'caution-fig',
  closed: 'off',
  unpublished: 'off',
  retired: 'off',
};

export function Lamp({ state }: { state: PublicState | string | null }) {
  const t = useTokens() as Record<string, string>;
  const s = (state ?? 'closed') as PublicState;
  const tone = TONE[s] ?? 'off';
  const colour = t[tone];

  return (
    <View style={styles.row}>
      <View style={[styles.flag, { backgroundColor: colour }]} />
      <Label variant="lab_sm" tone={tone}>
        {WORD[s] ?? s}
      </Label>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space['2'] },
  flag: { width: 8, height: 8 },
});
