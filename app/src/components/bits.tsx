import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Figure, Label, Words } from '@/components/type';
import { useTokens } from '@/hooks/use-theme';
import { TAP, faces, radius, schemes, space } from '@/theme';

/* ── flag ─────────────────────────────────────────────────────────────
   A square and a word. Square, not round: round means tappable in this
   system, and a state is a fact, not a control. */

export type FlagKind = 'ok' | 'warn' | 'off' | 'bad';

const FLAG_TONE: Record<FlagKind, 'ready' | 'caution-fig' | 'off' | 'stop-fig'> = {
  ok: 'ready',
  warn: 'caution-fig',
  off: 'off',
  bad: 'stop-fig',
};

export function Flag({ kind, children }: { kind: FlagKind; children: string }) {
  const t = useTokens() as Record<string, string>;
  const tone = FLAG_TONE[kind];
  return (
    <View style={styles.flag}>
      <View style={[styles.square, { backgroundColor: t[tone] }]} />
      <Label variant="lab_sm" tone={tone as never}>
        {children}
      </Label>
    </View>
  );
}

/* ── tip ──────────────────────────────────────────────────────────────
   An icon and a sentence, ruled off nothing. The sentence is always the
   specific one: what happened, and what it means for this driver now. */

export function Tip({
  icon = 'info',
  kind = 'quiet',
  children,
}: {
  icon?: IconName;
  kind?: 'quiet' | 'warn' | 'bad';
  children: ReactNode;
}) {
  const t = useTokens();
  const ink = kind === 'bad' ? t['stop-fig'] : kind === 'warn' ? t['caution-fig'] : t['ink-3'];
  return (
    <View
      accessibilityRole={kind === 'quiet' ? undefined : 'alert'}
      style={[styles.tip, { borderColor: t.rule, backgroundColor: t['paper-lo'] }]}
    >
      <View style={styles.tipIcon}>
        <Icon name={icon} size={15} color={ink} />
      </View>
      <View style={styles.tipBody}>
        {typeof children === 'string' ? (
          <Words variant="note" tone="ink-2">
            {children}
          </Words>
        ) : (
          children
        )}
      </View>
    </View>
  );
}

/* ── lede ─────────────────────────────────────────────────────────────
   A label over the one enormous figure that answers the question the
   screen exists to answer. One per screen, never two. */

export function Lede({
  label,
  value,
  unit,
  tone,
}: {
  label: string;
  value: string;
  unit?: string;
  tone?: 'money' | 'ready' | 'off' | 'stop-fig' | 'ink';
}) {
  return (
    <View style={styles.lede}>
      <Label variant="lab">{label}</Label>
      <Figure size="mega" value={value} unit={unit} tone={tone} />
    </View>
  );
}

/* ── group ────────────────────────────────────────────────────────────
   A region bounded by a rule, never a tile. This is what the system has
   instead of cards: no padding cost, no nesting, and it survives small. */

export function GroupHead({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={styles.ghd}>
      <Label variant="lab_i">{title}</Label>
      <View style={styles.spacer} />
      {right}
    </View>
  );
}

export function Group({ children, closed = true }: { children: ReactNode; closed?: boolean }) {
  const t = useTokens();
  return (
    <View
      style={[
        styles.group,
        { borderTopColor: t['rule-2'] },
        closed ? { borderBottomWidth: StyleSheet.hairlineWidth * 2, borderBottomColor: t['rule-2'] } : null,
      ]}
    >
      {children}
    </View>
  );
}

/* ── list row ─────────────────────────────────────────────────────────
   Icon, name, sub, and one reading on the right, in the same place every
   time. */

export function ListRow({
  icon,
  title,
  sub,
  body,
  right,
  onPress,
  disabled = false,
  accessibilityLabel,
}: {
  icon?: IconName;
  title: string;
  /** Tracked mono. Facts, units, codes. */
  sub?: string | null;
  /** Archivo. A sentence — use this when the second line is prose. */
  body?: string | null;
  right?: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const t = useTokens();

  const face = (
    <>
      {/* THE PLATE. The prototype draws a row's icon inside a 40 x 40 square
          bounded by the drawn rule — `.lrow .ic` — not as a bare glyph. It is
          what gives a list of stations its ruled, instrument look instead of
          reading as a phone contacts list. */}
      {icon ? (
        <View
          style={[
            styles.rowIcon,
            { borderColor: disabled ? t.rule : t['rule-2'] },
            disabled ? styles.rowIconOff : null,
          ]}
        >
          <Icon name={icon} size={19} color={disabled ? t['ink-dis'] : t['ink-2']} />
        </View>
      ) : null}
      <View style={styles.rowBody}>
        {/* `.lrow .nm` is 15px, not the 19px `t-name` used for a heading. A
            row's name is a row's name; at 19 it shouts over the figure beside
            it and the list stops reading as a board. */}
        <Text
          numberOfLines={1}
          style={[styles.rowName, { color: disabled ? t['ink-dis'] : t.ink }]}
        >
          {title}
        </Text>
        {/* `.lrow .sub` is its own rule — 11px mono, .09em, weight 500 — and
            not the tighter, smaller lab_sm used for a standalone label. */}
        {sub ? <Text style={[styles.rowSub, { color: t['ink-3'] }]}>{sub}</Text> : null}
        {body ? (
          <Words variant="note" tone="ink-3">
            {body}
          </Words>
        ) : null}
      </View>
    </>
  );

  const tail = right ? <View style={styles.rowRight}>{right}</View> : null;

  if (!onPress) {
    return (
      <View style={[styles.row, { borderBottomColor: t.rule }]}>
        {face}
        {tail}
      </View>
    );
  }

  /* A ROW THAT OPENS SOMETHING AND ALSO CARRIES ITS OWN ACTION IS NOT ONE
     BUTTON. Saved stations put a 44px navigate target at the end of a row that
     itself opens the station; wrapping the whole row would nest one control
     inside another — which the web build reports as invalid and which, on a
     phone, makes it a coin toss which of the two a thumb gets. So the tappable
     part is the face, and anything in `right` stays outside it with its own
     target. */
  const pressable = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        tail ? styles.rowFace : styles.row,
        tail ? null : { borderBottomColor: t.rule },
        { opacity: disabled ? 0.45 : pressed ? 0.6 : 1 },
      ]}
    >
      {face}
    </Pressable>
  );

  if (!tail) return pressable;

  return (
    <View style={[styles.row, { borderBottomColor: t.rule }]}>
      {pressable}
      {tail}
    </View>
  );
}

/* ── pager ────────────────────────────────────────────────────────────
   Three graduations, directly above the button that advances them, so
   cause and effect are in one glance. */

export function Pager({ of, at }: { of: number; at: number }) {
  const t = useTokens();
  return (
    <View style={styles.pgr} accessibilityLabel={`Step ${at} of ${of}`}>
      {Array.from({ length: of }, (_, i) => (
        <View
          key={i}
          style={[styles.pgrTick, { backgroundColor: i < at ? t.ink : t['rule-2'] }]}
        />
      ))}
    </View>
  );
}

/* ── chip ─────────────────────────────────────────────────────────────
   A filter. Each one excludes something real; a filter that never removes
   anything is a lie. */

export function Chip({
  label,
  on,
  onPress,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
}) {
  const t = useTokens();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: on ? t.ink : 'transparent',
          borderColor: on ? t.ink : t['rule-2'],
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      {on ? <Icon name="check" size={13} color={t.paper} /> : null}
      <Label variant="lab_sm" style={{ color: on ? t.paper : t.ink }}>
        {label}
      </Label>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return <View style={styles.chipRow}>{children}</View>;
}

/* ── split action ─────────────────────────────────────────────────────
   Two equal text actions divided by a hairline, no fill. The destructive
   one is last and is the only red word on the screen. */

export function SplitAct({
  left,
  right,
  onLeft,
  onRight,
  destructive = false,
}: {
  left: string;
  right: string;
  onLeft?: () => void;
  onRight?: () => void;
  destructive?: boolean;
}) {
  const t = useTokens();
  return (
    <View style={[styles.split, { borderTopColor: t.rule }]}>
      <Pressable
        accessibilityRole="button"
        onPress={onLeft}
        style={({ pressed }) => [styles.splitBtn, pressed ? { backgroundColor: t['paper-lo'] } : null]}
      >
        <Label variant="lab" tone="ink">
          {left}
        </Label>
      </Pressable>
      <View style={[styles.splitRule, { backgroundColor: t.rule }]} />
      <Pressable
        accessibilityRole="button"
        onPress={onRight}
        style={({ pressed }) => [styles.splitBtn, pressed ? { backgroundColor: t['paper-lo'] } : null]}
      >
        <Label variant="lab" tone={destructive ? 'stop-fig' : 'ink'}>
          {right}
        </Label>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  /* the tappable part of a row that also carries its own action */
  rowFace: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space['3'], minHeight: TAP },
  avatar: { borderRadius: radius['r-tap'], alignItems: 'center', justifyContent: 'center' },
  avatarTap: { alignItems: 'center', justifyContent: 'center' },
  flag: { flexDirection: 'row', alignItems: 'center', gap: space['2'] },
  square: { width: 8, height: 8 },

  tip: {
    flexDirection: 'row',
    gap: space['3'],
    padding: space['4'],
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  tipIcon: { paddingTop: 2 },
  tipBody: { flex: 1, gap: space['2'] },

  lede: { gap: space['3'], paddingVertical: space['4'] },

  ghd: {
    flexDirection: 'row',
    /* The prototype says `align-items:baseline`, and in CSS that lines the
       heading up with the text inside the action beside it. In React Native a
       44px tap target does not expose its text baseline that way, so baseline
       dropped the action half a line low and it read as a wrapped second line.
       Centring gets the result the prototype's rule is FOR. */
    alignItems: 'center',
    gap: space['3'],
    paddingTop: space['4'],
    paddingBottom: space['2'],
  },
  spacer: { flex: 1 },

  group: { borderTopWidth: StyleSheet.hairlineWidth * 2 },

  row: {
    minHeight: TAP + space['4'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    paddingVertical: space['3'],
    borderBottomWidth: StyleSheet.hairlineWidth * 2,
  },
  rowIcon: {
    width: 40,
    height: 40,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  rowIconOff: { borderStyle: 'dashed' },
  rowName: {
    fontFamily: faces.display,
    fontWeight: '700',
    fontSize: 15,
    lineHeight: 18,
    letterSpacing: -0.225,
  },
  rowSub: {
    fontFamily: faces.mono,
    fontWeight: '500',
    fontSize: 11,
    lineHeight: 11,
    letterSpacing: 0.99,
    textTransform: 'uppercase',
    fontVariant: ['tabular-nums'],
    marginTop: space['1'],
  },
  rowBody: { flex: 1, gap: space['1'] },
  rowRight: { alignItems: 'flex-end', gap: space['1'] },

  pgr: { flexDirection: 'row', gap: space['2'] },
  pgrTick: { width: 28, height: 2 },

  chipRow: { flexDirection: 'row', gap: space['2'], flexWrap: 'wrap' },
  chip: {
    minHeight: TAP - 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['2'],
    paddingHorizontal: space['4'],
    borderRadius: radius['r-tap'],
    borderWidth: StyleSheet.hairlineWidth * 2,
  },

  steps: { borderTopWidth: StyleSheet.hairlineWidth * 2 },
  step: { flexDirection: 'row', gap: space['3'], paddingVertical: space['4'] },
  pip: { width: 24, height: 24, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  stepBody: { flex: 1, gap: space['1'] },

  split: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth * 2 },
  splitBtn: { flex: 1, minHeight: TAP, alignItems: 'center', justifyContent: 'center' },
  splitRule: { width: StyleSheet.hairlineWidth * 2 },
});

export type { ViewStyle };

/* ── numbered steps ───────────────────────────────────────────────────
   An instruction leaflet or a handshake in progress. `done` fills the
   pip with ink; `now` outlines it; `wait` draws it at rule strength. */

export type StepState = 'done' | 'now' | 'wait' | 'bad';

export function Steps({
  items,
}: {
  items: { state?: StepState; title: string; sub?: string | null }[];
}) {
  const t = useTokens();
  return (
    <View style={[styles.steps, { borderTopColor: t['rule-2'] }]}>
      {items.map((s, i) => {
        const state = s.state ?? 'now';
        return (
          <View key={s.title} style={styles.step}>
            <View
              style={[
                styles.pip,
                {
                  borderColor:
                    state === 'bad' ? t.stop : state === 'wait' ? t['rule-2'] : t.ink,
                  backgroundColor: state === 'done' ? t.ink : 'transparent',
                },
              ]}
            >
              {state === 'done' ? (
                <Icon name="check" size={12} color={t.paper} />
              ) : (
                <Label
                  variant="lab_sm"
                  style={{ color: state === 'bad' ? t['stop-fig'] : t['ink-3'] }}
                >
                  {`${i + 1}`}
                </Label>
              )}
            </View>
            <View style={styles.stepBody}>
              <Words variant="h3" tone={state === 'wait' ? 'ink-dis' : 'ink'}>
                {s.title}
              </Words>
              {s.sub ? (
                <Words variant="note" tone={state === 'bad' ? 'stop-fig' : 'ink-3'}>
                  {s.sub}
                </Words>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/* ── avatar ───────────────────────────────────────────────────────────
   The driver's initials on a navy block.

   IT DOES NOT FLIP AT NIGHT. This is paper stock lettered on ink — a
   field by another name — so both schemes draw the same object, and the
   figures are taken from the paper scheme rather than the current one.
   Navy on paper measures 10.4:1 either way. */

export function initialsOf(first?: string | null, last?: string | null): string {
  const a = (first ?? '').trim().slice(0, 1);
  const b = (last ?? '').trim().slice(0, 1);
  return ((a + b) || '?').toUpperCase();
}

export function Avatar({
  initials,
  size = 40,
  onPress,
  label,
}: {
  initials: string;
  size?: number;
  onPress?: () => void;
  label?: string;
}) {
  const block = (
    <View
      style={[
        styles.avatar,
        { width: size, height: size, backgroundColor: schemes.paper.ink },
      ]}
    >
      <Text
        style={{
          fontFamily: faces.mono,
          fontWeight: '700',
          fontSize: size >= 64 ? 24 : 14,
          lineHeight: size >= 64 ? 24 : 14,
          letterSpacing: size >= 64 ? 0.96 : 0.56,
          color: schemes.paper.paper,
        }}
      >
        {initials}
      </Text>
    </View>
  );

  if (!onPress) return block;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={Math.max(0, (TAP - size) / 2)}
      style={({ pressed }) => [styles.avatarTap, pressed && { opacity: 0.8 }]}
    >
      {block}
    </Pressable>
  );
}
