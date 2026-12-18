import { Children, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Figure, Label, Words } from '@/components/type';
import { useTokens } from '@/hooks/use-theme';
import { space } from '@/theme';

/**
 * A board of cells, and the fact row. What this system has instead of cards:
 * a region bounded by a rule, never a tile — no padding cost, no nesting, and
 * it survives at small sizes.
 */

type Tone = 'money' | 'ready' | 'stop-fig' | 'caution-fig' | 'off' | 'ink' | 'ink-3';

export function Cell({
  label,
  value,
  unit,
  tone,
  lead = false,
}: {
  label: string;
  value: string;
  unit?: string;
  tone?: Tone;
  lead?: boolean;
}) {
  return (
    <View style={styles.cell}>
      <Figure size={lead ? 'lead' : 'board'} value={value} unit={unit} tone={tone} />
      <Label variant="lab_sm" style={styles.cellLabel}>
        {label}
      </Label>
    </View>
  );
}

/**
 * Two to four cells divided by hairlines.
 *
 * The hairlines are the point and they were missing: every cell sat flush
 * against the next with no rule between them, and the first one began at the
 * very edge of the screen, so a wallet balance ran into the bezel. The
 * prototype rules each cell off from its neighbour and gives the first the
 * page's own gutter — `.board .cell` and `.board .cell:first-child`. Without
 * that this is not a board, it is two figures that happen to be side by side.
 */
export function Board({ children, top = false }: { children: ReactNode; top?: boolean }) {
  const t = useTokens();
  const cells = Children.toArray(children).filter(Boolean);
  return (
    <View
      style={[
        styles.board,
        { borderBottomColor: t.rule },
        top ? { borderTopWidth: 2, borderTopColor: t.ink } : null,
      ]}
    >
      {cells.map((cell, i) => (
        <View
          key={i}
          style={[
            styles.slot,
            i === 0
              ? styles.slotFirst
              : { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: t.rule },
          ]}
        >
          {cell}
        </View>
      ))}
    </View>
  );
}

/**
 * Label left, figure right, no box. Facts are not interactive and must never
 * flash on touch.
 */
export function Fact({
  label,
  value,
  unit,
  total = false,
  tone,
}: {
  label: string;
  value: string;
  unit?: string;
  total?: boolean;
  tone?: Tone;
}) {
  const t = useTokens();
  return (
    <View
      style={[
        styles.fact,
        total ? { borderTopWidth: 2, borderTopColor: t.ink, paddingTop: space['3'] } : null,
      ]}
    >
      <Label variant={total ? 'lab_i' : 'lab'}>{label}</Label>
      <Figure size={total ? 'board' : 'row'} value={value} unit={unit} tone={tone} />
    </View>
  );
}

/**
 * Four readings on one line, separated by mono bullets — the secondary
 * telemetry a session screen needs and a board cell would over-dignify.
 */
export function StatLine({ items }: { items: { value: string; unit?: string }[] }) {
  return (
    <View style={styles.statline}>
      {items.map((it, i) => (
        <View key={`${it.value}-${i}`} style={styles.stat}>
          <Figure size="row" value={it.value} unit={it.unit} />
          {i < items.length - 1 ? (
            <Label variant="lab_sm" style={styles.dot}>
              ·
            </Label>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  board: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth * 2 },
  cell: { flex: 1, paddingVertical: space['3'], minWidth: 0 },
  slot: { flex: 1, minWidth: 0, paddingLeft: space['4'] },
  slotFirst: { paddingLeft: space.gutter },
  cellLabel: { marginTop: space['2'] },
  fact: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: space['4'],
    paddingVertical: space['3'],
  },
  money: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: space['4'],
    paddingVertical: space['3'],
    borderBottomWidth: StyleSheet.hairlineWidth * 2,
  },
  moneyLeft: { flex: 1, gap: space['1'] },
  statline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: space['2'] },
  stat: { flexDirection: 'row', alignItems: 'baseline', gap: space['2'] },
  dot: { marginLeft: space['1'] },
});

/**
 * A money line. The label carries the working — "Energy · 24.8 kWh × 5.50" —
 * and the figure sits right, so a driver can check the arithmetic without
 * being shown a second screen. `nil` draws a line that is genuinely zero at
 * rule strength rather than hiding it: a charge with no idle fee should say
 * so, because that is the line people worry about.
 */
export function MoneyLine({
  label,
  working,
  value,
  kind = 'normal',
}: {
  label: string;
  working?: string | null;
  value: string;
  kind?: 'normal' | 'nil' | 'warn' | 'total';
}) {
  const t = useTokens();
  const dim = kind === 'nil';

  return (
    <View
      style={[
        styles.money,
        { borderBottomColor: t.rule },
        kind === 'total'
          ? { borderTopWidth: 2, borderTopColor: t.ink, borderBottomWidth: 0, paddingTop: space['3'] }
          : null,
      ]}
    >
      <View style={styles.moneyLeft}>
        <Words variant={kind === 'total' ? 'h3' : 'body'} tone={dim ? 'ink-3' : 'ink-2'}>
          {label}
        </Words>
        {working ? <Label variant="lab_sm">{working}</Label> : null}
      </View>
      <Figure
        size={kind === 'total' ? 'board' : 'row'}
        value={value}
        tone={kind === 'warn' ? 'caution-fig' : dim ? 'ink-3' : kind === 'total' ? 'money' : undefined}
      />
    </View>
  );
}
