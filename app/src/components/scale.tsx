import { Animated, StyleSheet, View } from 'react-native';

import { useHasAct } from '@/components/act';
import { Label } from '@/components/type';
import { useEased } from '@/hooks/use-eased';
import { useTokens } from '@/hooks/use-theme';
import { fields } from '@/theme';
import { space } from '@/theme';

/**
 * The graduated scale — the system's signature device, and what this product
 * has instead of dials and plain progress bars. A fuel gauge, a multimeter and
 * a pressure gauge all read off graduations against a datum, and so does this.
 *
 *   · 2% minor graduations, 10% major
 *   · a datum at the limit setpoint, crossing the track so it reads as a
 *     setpoint and not as a second fill
 *   · the reading labelled at the head of the fill, where a needle would be
 *   · the fill and its head glide to each new reading over `motion.state`;
 *     the datum does not, because it tracks a finger on the limit slider and
 *     anything that lags behind a finger reads as a dropped touch
 *   · numerals at 0 / 20 / 40 / 60 / 80 / 100
 *
 * The track is bounded by a drawn rule in both themes, so the boundary rather
 * than the fill carries the contrast against whichever ground it sits on —
 * orange on paper measures 2.54:1 and green 2.23:1, which is exactly why
 * neither is ever asked to draw a thin line.
 */

const MINOR = 2;
const MAJOR = 10;
const NUMERALS = [0, 20, 40, 60, 80, 100];

type State = 'ready' | 'idle' | 'bad';

export function Scale({
  /** 0–100. */
  value,
  /** The setpoint, 0–100. Omit for a scale with no limit. */
  setpoint,
  /** What the needle says. Already formatted. */
  head,
  state = 'ready',
  label,
  onField = false,
}: {
  value: number;
  setpoint?: number | null;
  head?: string;
  state?: State;
  label?: string;
  /** Drawn inside a painted field: ink on a white plate, both themes. */
  onField?: boolean;
}) {
  const t = useTokens();
  const hasAct = useHasAct();

  const pct = Math.max(0, Math.min(100, value));
  const set = setpoint == null ? null : Math.max(0, Math.min(100, setpoint));

  // The travelled position: one animated value drives both the fill's width
  // and the head's offset, so the label can never part company with the fill.
  const travelled = useEased(pct).interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  const fill = onField
    ? fields['on-field']
    : state === 'bad'
      ? t.stop
      : state === 'idle'
        ? t['ink-dis']
        : t.ready;
  const headInk = onField
    ? fields['on-field']
    : state === 'bad'
      ? t['stop-fig']
      : state === 'idle'
        ? t['ink-3']
        : t.ready;
  // The datum is the setpoint, and a setpoint is money-coloured — unless the
  // screen carries the act, in which case the law demotes it with everything
  // else. Same rule, same single source.
  const datum = onField ? fields['on-field'] : hasAct ? t.ink : t.money;

  const plate = onField ? fields['field-plate'] : t['paper-lo'];
  const rule = onField ? fields['on-field'] : t['rule-2'];

  const ticks: number[] = [];
  for (let p = 0; p <= 100; p += MINOR) ticks.push(p);

  return (
    <View style={styles.wrap} accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}
      accessibilityLabel={label}>
      {head ? (
        <View style={styles.headRow}>
          <Animated.View style={[styles.headAt, { left: travelled }]}>
            <Label variant="lab_sm" style={{ color: headInk }}>
              {head}
            </Label>
          </Animated.View>
        </View>
      ) : (
        <View style={styles.headRow} />
      )}

      <View style={[styles.track, { backgroundColor: plate, borderColor: rule }]}>
        <Animated.View
          style={[styles.fill, { width: travelled, backgroundColor: fill }]}
        />
      </View>

      {set != null ? (
        <View style={[styles.datum, { left: `${set}%`, backgroundColor: datum }]} />
      ) : null}

      <View style={styles.ticks}>
        {ticks.map((p) => (
          <View
            key={p}
            style={[
              styles.tick,
              p % MAJOR === 0 ? styles.tickMajor : null,
              { left: `${p}%`, backgroundColor: rule },
            ]}
          />
        ))}
      </View>

      <View style={styles.nums}>
        {NUMERALS.map((n, i) => (
          <View
            key={n}
            style={[
              styles.num,
              { left: `${n}%` },
              i === 0 ? styles.numFirst : null,
              i === NUMERALS.length - 1 ? styles.numLast : null,
            ]}
          >
            <Label
              variant="lab_sm"
              style={
                set != null && n === Math.round(set / 20) * 20
                  ? { color: datum }
                  : onField
                    ? { color: fields['on-field'] }
                    : undefined
              }
            >
              {`${n}`}
            </Label>
          </View>
        ))}
      </View>
    </View>
  );
}

const TRACK_TOP = 20;

const styles = StyleSheet.create({
  wrap: { height: 76, position: 'relative' },
  headRow: { height: 16, position: 'relative' },
  headAt: { position: 'absolute', top: 0, transform: [{ translateX: -20 }] },
  track: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: TRACK_TOP,
    height: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  datum: { position: 'absolute', top: 16, height: 28, width: 2, marginLeft: -1 },
  ticks: { position: 'absolute', left: 0, right: 0, top: 40, height: 12 },
  tick: { position: 'absolute', top: 0, width: 1, height: 4, marginLeft: -0.5 },
  tickMajor: { height: 12 },
  nums: { position: 'absolute', left: 0, right: 0, top: 56, height: 12 },
  num: { position: 'absolute', top: 0, transform: [{ translateX: -6 }] },
  numFirst: { transform: [{ translateX: 0 }] },
  numLast: { transform: [{ translateX: -14 }] },
  spacer: { height: space['1'] },
});
