import { useEffect, useRef, useState } from 'react';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Tip } from '@/components/bits';
import { Icon } from '@/components/icon';
import { Words } from '@/components/type';
import { useStill } from '@/hooks/use-still';
import { useTokens } from '@/hooks/use-theme';
import { bayFromCode } from '@/lib/bay-code';
import { space } from '@/theme';

/**
 * THE VIEWFINDER, WITH A CAMERA BEHIND IT.
 *
 * It was a drawing until now — corners, a sweep and an accessibility label
 * claiming to be a camera, over nothing. The frame was right, so it is kept
 * and the camera is put behind it.
 *
 * Three things this does that a plain camera does not:
 *
 *  · It asks for the camera when the driver reaches THIS screen, not at
 *    launch. A permission prompt that arrives before anyone knows what it is
 *    for is a permission prompt that gets declined.
 *  · It reads QR only. The bays carry QR; accepting every barcode format a
 *    phone can decode just means more ways to scan the wrong thing.
 *  · It locks after the first code it understands. A camera fires
 *    onBarcodeScanned many times a second, and without the lock one sticker
 *    starts a dozen navigations.
 */
export function Scanner({
  onCode,
  onNoCamera,
}: {
  /** A bay id, already validated. Never raw scanner text. */
  onCode: (bayId: string) => void;
  /** Offered when the camera cannot be used, so the screen can show the keypad. */
  onNoCamera?: () => void;
}) {
  const t = useTokens();
  const [permission, requestPermission] = useCameraPermissions();
  const locked = useRef(false);

  // Asked for on arrival here, once, and never again automatically: a second
  // automatic prompt after a refusal is nagging, and the OS will not show it
  // anyway.
  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) void requestPermission();
  }, [permission, requestPermission]);

  const frame = (
    <>
      <View style={[styles.corner, styles.tl, { borderColor: t.ink }]} />
      <View style={[styles.corner, styles.tr, { borderColor: t.ink }]} />
      <View style={[styles.corner, styles.bl, { borderColor: t.ink }]} />
      <View style={[styles.corner, styles.br, { borderColor: t.ink }]} />
    </>
  );

  if (!permission) {
    return (
      <View style={[styles.viewfinder, { borderColor: t['rule-2'], backgroundColor: t['paper-lo'] }]}>
        <Words variant="note">Waking the camera…</Words>
        {frame}
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.gap}>
        <Tip icon="alert" kind="warn">
          {permission.canAskAgain
            ? 'SPERO needs the camera to read the code on the bay. Nothing is recorded and no image leaves your phone.'
            : 'The camera is turned off for SPERO. You can turn it on in your phone’s settings, or type the bay ID instead — it is printed under the code.'}
        </Tip>
        <View style={styles.gap}>
          {permission.canAskAgain ? (
            <Button label="Allow the camera" tone="ink" icon="qr" onPress={() => void requestPermission()} />
          ) : null}
          {onNoCamera ? (
            <View style={permission.canAskAgain ? styles.under : undefined}>
              <Button label="Type the bay ID instead" tone="line" onPress={onNoCamera} />
            </View>
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <View
      style={[styles.viewfinder, { borderColor: t['rule-2'], backgroundColor: t['paper-lo'] }]}
      accessibilityRole="image"
      accessibilityLabel="Camera viewfinder. Point it at the code on the front of the unit."
    >
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={({ data }) => {
          if (locked.current) return;
          const bay = bayFromCode(data);
          // A code we do not recognise is NOT an error to shout about — a
          // driver sweeping a cabinet will cross a wifi sticker and a serial
          // label on the way. Stay quiet and keep looking.
          if (!bay) return;
          locked.current = true;
          onCode(bay);
        }}
      />
      {frame}
      <Sweep colour={t.ink} />
    </View>
  );
}

/* ── the sweep ────────────────────────────────────────────────────────
   One graduation travelling the frame, capped at both ends the way every
   other graduation in this product is. It is the only thing on the screen
   that moves, and like every animation here it stops for anyone who has
   asked the phone for less motion. */

function Sweep({ colour }: { colour: string }) {
  const [h, setH] = useState(0);
  const still = useStill();
  const y = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (still || !h) return undefined;
    const leg = (to: number) =>
      Animated.timing(y, {
        toValue: to,
        duration: 1300,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      });
    const loop = Animated.loop(Animated.sequence([leg(1), leg(0)]));
    loop.start();
    return () => loop.stop();
  }, [still, h, y]);

  const top = h * 0.08;
  const travel = h * 0.84;

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={(e) => setH(e.nativeEvent.layout.height)}
    >
      <Animated.View
        style={[
          styles.sweep,
          { backgroundColor: colour, top: still ? h / 2 : top },
          still
            ? null
            : {
                transform: [
                  { translateY: y.interpolate({ inputRange: [0, 1], outputRange: [0, travel] }) },
                ],
              },
        ]}
      >
        <View style={[styles.sweepCap, styles.capL, { backgroundColor: colour }]} />
        <View style={[styles.sweepCap, styles.capR, { backgroundColor: colour }]} />
      </Animated.View>
    </View>
  );
}

const CORNER = 26;

const styles = StyleSheet.create({
  sweep: { position: 'absolute', left: 0, right: 0, height: 2 },
  sweepCap: { position: 'absolute', top: -4, width: 2, height: 10 },
  capL: { left: 0 },
  capR: { right: 0 },
  viewfinder: {
    marginTop: space['6'],
    aspectRatio: 1,
    borderWidth: StyleSheet.hairlineWidth * 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  corner: { position: 'absolute', width: CORNER, height: CORNER, borderWidth: 2 },
  tl: { top: -1, left: -1, borderRightWidth: 0, borderBottomWidth: 0 },
  tr: { top: -1, right: -1, borderLeftWidth: 0, borderBottomWidth: 0 },
  bl: { bottom: -1, left: -1, borderRightWidth: 0, borderTopWidth: 0 },
  br: { bottom: -1, right: -1, borderLeftWidth: 0, borderTopWidth: 0 },
  under: { marginTop: space['3'] },
  gap: { marginTop: space['5'] },
});
