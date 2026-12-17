import { StyleSheet, View } from 'react-native';

import { Label, Words } from '@/components/type';
import { useTokens } from '@/hooks/use-theme';
import { space } from '@/theme';

type Kind = 'stop' | 'caution' | 'quiet';

const FIG: Record<Kind, 'stop-fig' | 'caution-fig' | 'ink-3'> = {
  stop: 'stop-fig',
  caution: 'caution-fig',
  quiet: 'ink-3',
};

/**
 * Something went wrong, or is worth knowing. The body is the database's own
 * sentence or the gateway's — never a paraphrase, and never "something went
 * wrong", which tells a driver standing at a charger nothing at all.
 */
export function Notice({
  title,
  body,
  kind = 'stop',
}: {
  title: string;
  body?: string | null;
  kind?: Kind;
}) {
  const t = useTokens();
  return (
    <View
      accessibilityRole="alert"
      style={[styles.box, { borderColor: t.rule, backgroundColor: t['paper-lo'] }]}
    >
      <Label variant="lab_sm" tone={FIG[kind]}>
        {title}
      </Label>
      {body ? (
        <Words variant="note" tone="ink-2">
          {body}
        </Words>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    padding: space['4'],
    borderWidth: StyleSheet.hairlineWidth * 2,
    gap: space['2'],
  },
});
