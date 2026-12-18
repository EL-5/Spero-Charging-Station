import { StyleSheet, View } from 'react-native';

import { Scale } from '@/components/scale';
import { Label, Words } from '@/components/type';
import { fields, space, type as T } from '@/theme';
import { Text } from 'react-native';

/**
 * The live reading as one painted object: the lamp, the label, the enormous
 * figure and the scale, readable at arm's length in direct sun.
 *
 * It is a FIELD — green, theme-locked, navy lettered on it in both themes —
 * so everything inside is repainted in --on-field and nothing here reads a
 * theme token. Green appears exactly once on a screen, and this is it.
 */
export function LiveField({
  /** null when the car has not reported. Drawn as a dash, never as 0. */
  pct,
  setpoint,
  toGo,
  /* THE UNIT IS NOT OPTIONAL AND NOT ASSUMED. This slot used to stamp " min"
     on whatever it was given, which meant home read kilowatts as minutes and
     the wallet read cedis as minutes. A figure whose unit is decided somewhere
     other than where the figure comes from is a figure waiting to lie. */
  unit,
  eta,
  bay,
}: {
  pct: number | null;
  setpoint: number | null;
  toGo: string;
  unit: string;
  eta: string;
  bay: string;
}) {
  const ink = fields['on-field'];

  return (
    <View style={[styles.field, { backgroundColor: fields['field-grass'], borderBottomColor: ink }]}>
      <View style={styles.head}>
        <View style={[styles.lamp, { backgroundColor: ink }]} />
        <Label variant="lab_i" style={{ color: ink }}>
          Charging
        </Label>
        <View style={styles.spacer} />
        <Label variant="lab" style={{ color: ink }}>
          {bay}
        </Label>
      </View>

      <View style={styles.readingRow}>
        <Text style={[T.figures.mega as never, { color: ink }]}>
          {pct == null ? '—' : pct}
          {pct == null ? null : (
            <Text style={[T.figures.mega_unit as never, { color: ink }]}>%</Text>
          )}
        </Text>
        <View style={styles.toGo}>
          <Text style={[T.figures.lead as never, { color: ink }]}>
            {toGo}
            <Text style={[T.figures.lead_unit as never, { color: ink }]}>{` ${unit}`}</Text>
          </Text>
          <Label variant="lab" style={{ color: ink, marginTop: space['2'] }}>
            {eta}
          </Label>
        </View>
      </View>

      <Scale value={pct ?? 0} setpoint={setpoint} state={pct == null ? 'idle' : 'ready'} onField />
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    paddingTop: space['3'],
    paddingHorizontal: space.gutter,
    paddingBottom: space['4'],
    borderBottomWidth: 1.5,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: space['2'] },
  lamp: { width: 8, height: 8 },
  spacer: { flex: 1 },
  readingRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space['3'],
    paddingTop: space['3'],
    paddingBottom: space['1'],
  },
  toGo: { flex: 1, alignItems: 'flex-end' },
});
