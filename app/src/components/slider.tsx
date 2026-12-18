import { useRef, useState } from 'react';
import { PanResponder, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { useHasAct } from '@/components/act';
import { Figure, Label } from '@/components/type';
import { useTokens } from '@/hooks/use-theme';
import { TAP, radius, space } from '@/theme';

/**
 * The charge limit — the one control that makes the graduated scale mean
 * anything.
 *
 * It sets the datum drawn on every scale in the product: home's gauge, the
 * session screen, the arrival clock, the "to 80%" countdown. So the filled
 * track carries the money colour, exactly as the datum does, and the two agree
 * by construction rather than by a designer remembering. On a screen that
 * carries the act both demote together.
 *
 * The thumb is round because it can be pressed; the track is a scale and is
 * not. It announces itself as adjustable, so the increment and decrement
 * gestures a screen reader sends move it by one step like everything else.
 */
export function Slider({
  value,
  onChange,
  onCommit,
  min = 50,
  max = 100,
  step = 5,
  label = 'Charge to',
  disabled = false,
}: {
  value: number;
  onChange: (next: number) => void;
  /** Called when the finger lifts — the moment to write it down. */
  onCommit?: (next: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label?: string;
  disabled?: boolean;
}) {
  const t = useTokens();
  const hasAct = useHasAct();
  const fill = disabled ? t['ink-dis'] : hasAct ? t.ink : t.money;

  const [width, setWidth] = useState(0);
  const latest = useRef(value);
  latest.current = value;
  const span = max - min;

  function snap(x: number): number {
    if (width <= 0) return latest.current;
    const raw = min + (Math.max(0, Math.min(width, x)) / width) * span;
    return Math.max(min, Math.min(max, Math.round(raw / step) * step));
  }

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !disabled,
      onMoveShouldSetPanResponder: () => !disabled,
      // locationX is measured inside the responder view for both the first
      // touch and every move, so the track needs no screen-space measurement.
      onPanResponderGrant: (e) => onChange(snap(e.nativeEvent.locationX)),
      onPanResponderMove: (e) => onChange(snap(e.nativeEvent.locationX)),
      onPanResponderRelease: () => onCommit?.(latest.current),
      onPanResponderTerminate: () => onCommit?.(latest.current),
    }),
  ).current;

  function measure(e: LayoutChangeEvent) {
    setWidth(e.nativeEvent.layout.width);
  }

  const pct = span === 0 ? 0 : ((value - min) / span) * 100;

  function nudge(by: number) {
    const next = Math.max(min, Math.min(max, value + by));
    onChange(next);
    onCommit?.(next);
  }

  return (
    <View>
      <View style={styles.head}>
        <Label variant="lab">{label}</Label>
        <View style={styles.spacer} />
        <Figure size="board" value={`${value}`} unit="%" tone={disabled ? 'ink-3' : undefined} />
      </View>

      <View
        style={styles.hit}
        onLayout={measure}
        accessibilityRole="adjustable"
        accessibilityLabel={`${label}, per cent`}
        accessibilityValue={{ min, max, now: value }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) =>
          nudge(e.nativeEvent.actionName === 'increment' ? step : -step)
        }
        {...pan.panHandlers}
      >
        <View
          style={[styles.track, { backgroundColor: t['paper-lo'], borderColor: t['rule-2'] }]}
          pointerEvents="none"
        >
          <View style={[styles.fill, { width: `${pct}%`, backgroundColor: fill }]} />
        </View>
        <View
          pointerEvents="none"
          style={[
            styles.thumb,
            {
              left: `${pct}%`,
              backgroundColor: t.paper,
              borderColor: fill,
            },
          ]}
        />
      </View>
    </View>
  );
}

const THUMB = 28;

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'baseline', gap: space['3'], marginBottom: space['1'] },
  spacer: { flex: 1 },
  hit: { height: TAP, justifyContent: 'center' },
  track: { height: 16, borderWidth: 1.5, overflow: 'hidden' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  thumb: {
    position: 'absolute',
    width: THUMB,
    height: THUMB,
    marginLeft: -THUMB / 2,
    borderRadius: radius['r-tap'],
    borderWidth: 3,
  },
});
